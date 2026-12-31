import { Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';

@Injectable()
export class AnalyticsService {
  private logger = new Logger(AnalyticsService.name);
  private readonly trackingDisabled = process.env.AMOL_DISABLE_TRACKING === '1';

  constructor(private readonly httpService: HttpService) {}

  /**
   * Sends an event to the first-party server GTM Data Client. A successful
   * response means the event was claimed by the published server container,
   * so it is visible in the hosting event log and can run the existing tags.
   */
  public async trackServerContainerEvent(
    eventName: string,
    eventData: Record<string, any>,
    // The buyer's own first-party cookies, for tags that read an id only from there.
    cookies: Record<string, string | undefined> = {},
  ): Promise<any> {
    if (this.trackingDisabled) {
      return { accepted: false, status: null, disabled: true };
    }

    const endpoint = 'https://server.amolbooks.com/data';
    // Match the Stape Data Tag "auto" transport already used by the web GTM
    // container. Tagioo accepts the SDK POST-body transport too, but its
    // Purchase Inspector only extracts value/transaction metadata from the
    // event + dtdc request shape used by the existing browser purchases.
    const encodedEventData = Buffer.from(
      JSON.stringify(eventData),
      'utf8',
    ).toString('base64');
    // Ids come from the browser: anything that is not a plain cookie value is left out.
    const cookie = Object.entries(cookies)
      .filter(([, value]) => value && /^[\w.~:%+/=-]+$/.test(value))
      .map(([name, value]) => `${name}=${value}`)
      .join('; ');
    const response = await firstValueFrom(
      this.httpService.get(
        endpoint,
        {
          ...(cookie ? { headers: { Cookie: cookie } } : {}),
          params: { v: 2, event: eventName, dtdc: encodedEventData },
          timeout: 10000,
        },
      ),
    );

    return {
      accepted: response.status >= 200 && response.status < 300,
      status: response.status,
    };
  }

  /**
   * Tracker
   * trackFbConversionEvent()
   */
  public async trackFbConversionEventClient(
    fbPixelId: string,
    fbPixelAccessToken: string,
    data: any,
  ) {
    if (this.trackingDisabled) return null;

    const fbEndpoint = `https://graph.facebook.com/v22.0/${fbPixelId}/events`;

    try {
      const response = await firstValueFrom(
        this.httpService.post(fbEndpoint, data, {
          params: { access_token: fbPixelAccessToken },
          // Never leave a background conversion stuck indefinitely. Manual
          // orders retry with the same event_id, so Meta can safely deduplicate
          // an ambiguous network response.
          timeout: 10000,
        }),
      );

      return response.data;
    } catch (error) {
      // Log error details but don't throw - Facebook API errors shouldn't break the application
      const errorMessage = error?.response?.data?.error?.message || error?.message || 'Unknown error';
      const errorCode = error?.response?.status || error?.code || 'N/A';
      
      this.logger.warn(
        `Facebook Conversion API error (${errorCode}): ${errorMessage}`,
      );
      
      // Log full error in debug mode
      if (error?.response?.data) {
        this.logger.debug('Facebook API error details:', JSON.stringify(error.response.data, null, 2));
      }
      
      // Return null instead of throwing - allows the application to continue
      return null;
    }
  }
}
