import { Controller, Get, Req, Res } from '@nestjs/common';
import { AppService } from './app.service';
import express from 'express';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}
  
  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  @Get('stream.mjpeg')
  getCameraStream(@Req() req: express.Request, @Res() res: express.Response) {
    return this.appService.getCameraStream(req, res);
  }
}
