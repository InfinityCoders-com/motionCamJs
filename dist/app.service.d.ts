import { Request, Response } from 'express';
export declare class AppService {
    private readonly logger;
    cors(): {
        'Access-Control-Allow-Origin': string;
        'Access-Control-Allow-Methods': string;
    };
    getHello(): string;
    detectCmd(): string | null;
    parseFrames(chunk: Buffer, buf: Buffer, onFrame: (frame: Buffer) => void): Buffer;
    getCameraStream(req: Request, res: Response): void;
}
