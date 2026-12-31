import { firstValueFrom } from 'rxjs';
import { ServiceUnavailableException } from '@nestjs/common';
import { Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class BulkSmsService {
  private logger = new Logger(BulkSmsService.name);

  constructor(
    private readonly httpService: HttpService,
    private configService: ConfigService,
  ) {}

  /**
   * BULK SMS METHODS
   * sentSingleSms
   */
  // public sentSingleSms(phoneNo: string, message: string) {
  //   const api_token = this.configService.get<string>('api_token');
  //   const sid = this.configService.get<string>('sid');
  //   const SSL_SMS_API = this.configService.get<string>('SSL_SMS_API');
  //
  //   if (phoneNo) {
  //     // SMS
  //     const smsData = {
  //       api_token: api_token,
  //       msisdn: '88' + phoneNo,
  //       sms: message || '',
  //       sid: sid,
  //       csms_id: phoneNo,
  //     };
  //     // console.log(smsData);
  //     this.httpService
  //       .get<{ data: any }>(SSL_SMS_API, { params: smsData })
  //       .subscribe(
  //         (res) => {
  //           // console.log(res)
  //         },
  //         (error) => {
  //           console.log(error)
  //         },
  //       );
  //   }
  // }

  // public sentSingleSms(phoneNo: string, message: string) {
  //   const username = this.configService.get<string>('smsSenderUsername');
  //   const smsSenderSecret = this.configService.get<string>('smsSenderSecret');
  //   const senderId = this.configService.get<string>('smsSenderId');
  //
  //   // const url =
  //   //   'http://66.45.237.70/api.php?username=' +
  //   //   username +
  //   //   '&password=' +
  //   //   password +
  //   //   '&number=' +
  //   //   phoneNo +
  //   //   '&message=' +
  //   //   message;
  //
  //   const url = `https://www.880sms.com/smsapi?api_key=${smsSenderSecret}&type=text&contacts=${phoneNo}&senderid=${senderId}&msg=${message}`;
  //
  //   // console.log('url', url);
  //
  //   this.httpService.get<{ data: string }>(url, {}).subscribe(
  //     (res) => {
  //       // console.log(res.data.data);
  //       // console.log(res.data);
  //     },
  //     (error) => {
  //       console.log('error', error);
  //       this.logger.error(error);
  //     },
  //   );
  // }
  // Authentication SMS must acknowledge failure; never log OTPs or gateway bodies.
  async sendOrderAccessOtp(phoneNo: string, message: string): Promise<void> {
    const token = this.configService.get<string>('greenwebsmsToken');
    if (!token) throw new ServiceUnavailableException('SMS unavailable');
    const params = new URLSearchParams({ token, to: phoneNo, message });
    try {
      const response = await firstValueFrom(this.httpService.post(
        // Without ?json the gateway answers in plain text ("Ok: ..." or "Error: ...").
        'https://api.bdbulksms.net/api.php?json', params.toString(),
        { timeout: 10000, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } },
      ));
      let result = response.data;
      if (typeof result === 'string') result = JSON.parse(result);
      const rows = Array.isArray(result) ? result : [result];
      if (!rows.length || rows.some(row => String(row?.status).toUpperCase() !== 'SENT')) throw new Error('not accepted by the SMS gateway');
    } catch (error) {
      // Only the kind of failure: the gateway's words can hold the token, the number and the code.
      this.logger.warn(`Code SMS failed: ${error?.name === 'SyntaxError' ? 'unreadable gateway answer' : error?.code || error?.response?.status || 'not accepted by the SMS gateway'}`);
      throw new ServiceUnavailableException('SMS unavailable');
    }
  }

  public sentSingleSms(phoneNo: string, message: string) {
    try {
      const token = this.configService.get<string>('greenwebsmsToken');
      const params = new URLSearchParams();
      params.append('token', token);
      params.append('to', phoneNo);
      params.append('message', message);

      this.httpService
        .post<{ data: string }>('https://api.bdbulksms.net/api.php', params.toString(), {
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        })
        .subscribe(
          (res) => this.logger.log(`SMS sent to ${phoneNo}:`, res.data),
          (error) => this.logger.error(`SMS failed to ${phoneNo}:`, error?.message || error),
        );
    } catch (error) {
      this.logger.error(`sentSingleSms error for ${phoneNo}:`, error?.message || error);
    }
  }
}
