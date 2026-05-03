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
    res.setHeader('Content-Type', 'multipart/x-mixed-replace; boundary=frame');
    return this.appService.getCameraStream(req, res);
  }
}
