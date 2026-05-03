import { Injectable, Logger } from '@nestjs/common';
import { spawn, execSync } from 'child_process';
import { Request, Response } from 'express';
import * as os from 'os';

const argv = process.argv.slice(2);
const arg = (k: string, d: string) => {
  const i = argv.indexOf(`--${k}`);
  return i !== -1 ? argv[i + 1] : d;
};

const WIDTH = +arg('width', '1920');
const HEIGHT = +arg('height', '1080');
const FPS = +arg('fps', '15');
const QUALITY = +arg('quality', '50');

let cameraSettings = {
  brightness: 0.0,
  contrast: 1.0,
  saturation: 1.0,
  sharpness: 1.0,
  denoise: 'auto',
  exposure: 'normal',
  vflip: false,
  hflip: false,
};

@Injectable()
export class AppService {
  private readonly logger = new Logger(AppService.name);

  cors() {
    return {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
    };
  }

  getHello(): string {
    return 'Camera Server is running!';
  }

  detectCmd() {
    for (const c of ['rpicam-vid', 'libcamera-vid']) {
      try {
        const cmd = os.platform() === 'win32' ? 'where' : 'which';
        execSync(`${cmd} ${c}`, { stdio: 'ignore' });
        return c;
      } catch (_) {}
    }
    try {
      execSync('ffmpeg -version', { stdio: 'ignore' });
      return 'ffmpeg';
    } catch (_) {}
    return null;
  }

  parseFrames(chunk: Buffer, buf: Buffer, onFrame: (frame: Buffer) => void): Buffer {
    let data = buf.length === 0 ? chunk : Buffer.concat([buf, chunk]);
    const startTag = Buffer.from([0xff, 0xd8]);
    const endTag = Buffer.from([0xff, 0xd9]);

    let startIndex = data.indexOf(startTag);
    while (startIndex !== -1) {
      const endIndex = data.indexOf(endTag, startIndex + 2);
      if (endIndex !== -1) {
        onFrame(data.slice(startIndex, endIndex + 2));
        data = data.slice(endIndex + 2);
        startIndex = data.indexOf(startTag);
      } else {
        break;
      }
    }

    if (data.length > 5000000) {
      this.logger.warn('Buffer limit exceeded, clearing to prevent memory leak');
      data = Buffer.alloc(0);
    }
    return data;
  }

  getCameraStream(req: Request, res: Response): void {
    const CAM_CMD = this.detectCmd();

    if (!CAM_CMD) {
      this.logger.warn('❌ No camera command found. Sending 503.');
      res.writeHead(503, this.cors());
      res.end('Camera command (rpicam-vid / libcamera-vid / ffmpeg) not found on this system.');
      return;
    }

    this.logger.log(`✅ Starting camera stream using: ${CAM_CMD}`);

    res.writeHead(200, {
      ...this.cors(),
      'Content-Type': 'multipart/x-mixed-replace; boundary=--FRAME',
      'Cache-Control': 'no-store, no-cache, must-revalidate, pre-check=0, post-check=0, max-age=0',
      'Pragma': 'no-cache',
      'Expires': '0',
      'Connection': 'keep-alive',
    });

    let args: string[] = [];

    if (CAM_CMD === 'ffmpeg') {
      const platform = os.platform();
      let inputArgs: string[] = [];

      if (platform === 'darwin') {
        inputArgs = ['-f', 'avfoundation', '-pix_fmt', 'uyvy422', '-framerate', '30', '-i', '0'];
      } else if (platform === 'linux') {
        inputArgs = ['-f', 'v4l2', '-i', '/dev/video0'];
      } else if (platform === 'win32') {
        inputArgs = ['-f', 'dshow', '-i', 'video=Integrated Camera'];
      }

      args = [
        '-loglevel', 'error',
        ...inputArgs,
        '-vf', `fps=${FPS},scale=${WIDTH}:${HEIGHT}`,
        '-c:v', 'mjpeg',
        '-q:v', '3',
        '-f', 'image2pipe',
        '-',
      ];
    } else {
      args = [
        '-t', '0',
        '--codec', 'mjpeg',
        '--nopreview',
        '--width', String(WIDTH),
        '--height', String(HEIGHT),
        '--framerate', String(FPS),
        '--quality', String(QUALITY),
        '--brightness', String(cameraSettings.brightness),
        '--contrast', String(cameraSettings.contrast),
        '--saturation', String(cameraSettings.saturation),
        '--sharpness', String(cameraSettings.sharpness),
        '--denoise', cameraSettings.denoise,
        '--exposure', cameraSettings.exposure,
        '-o', '-',
      ];

      if (cameraSettings.vflip) args.push('--vflip');
      if (cameraSettings.hflip) args.push('--hflip');
    }

    const proc = spawn(CAM_CMD, args);

    let buf: any = Buffer.alloc(0);
    proc.stdout.on('data', (chunk) => {
      buf = this.parseFrames(chunk, buf, (frame) => {
        try {
          const header = Buffer.from(`--FRAME\r\nContent-Type: image/jpeg\r\nContent-Length: ${frame.length}\r\n\r\n`);
          const footer = Buffer.from('\r\n');
          res.write(Buffer.concat([header, frame, footer]));
        } catch (err) {
          this.logger.error('Stream write error', err);
          proc.kill();
        }
      });
    });

    proc.stderr.on('data', (data) => {
      this.logger.error(`Camera process error: ${data.toString()}`);
    });

    proc.on('close', (code) => {
      this.logger.log(`Camera process closed with code ${code}`);
    });

    req.on('close', () => {
      this.logger.log('[MJPEG] Client disconnected');
      proc.kill();
    });
  }
}
