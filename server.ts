import express from 'express';
import multer from 'multer';
import cors from 'cors';
import { createServer as createViteServer } from 'vite';
import { v4 as uuidv4 } from 'uuid';
import path from 'path';
import fs from 'fs';
import ffmpeg from 'fluent-ffmpeg';
import ffmpegStatic from 'ffmpeg-static';
import { getAudioBase64 } from 'google-tts-api';
import { GoogleGenAI } from '@google/genai';

ffmpeg.setFfmpegPath(ffmpegStatic as string);

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());

const uploadDir = path.join(process.cwd(), 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir);
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    cb(null, `${uuidv4()}${path.extname(file.originalname)}`);
  },
});

const upload = multer({ storage });

const jobs = new Map<string, { status: string; progress: number; result?: string; error?: string }>();
const clients = new Map<string, express.Response[]>();

function sendProgress(jobId: string) {
  const job = jobs.get(jobId);
  if (!job) return;
  const jobClients = clients.get(jobId) || [];
  jobClients.forEach(client => {
    client.write(`data: ${JSON.stringify(job)}\n\n`);
  });
}

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

async function processVideo(jobId: string, videoPath: string, filterType: string, audioOption: string) {
  let uploadResponse: any = null;
  let audioPath: string | null = null;
  const outputPath = path.join(uploadDir, `${jobId}_output.mp4`);

  try {
    jobs.set(jobId, { status: 'extracting_script', progress: 10 });
    sendProgress(jobId);

    // 1. Upload video to Gemini and extract script
    uploadResponse = await ai.files.upload({
      file: videoPath,
      config: {
        mimeType: 'video/mp4',
      }
    });

    // Wait for video processing
    let fileState = await ai.files.get({ name: uploadResponse.name });
    while (fileState.state === 'PROCESSING') {
      await new Promise(resolve => setTimeout(resolve, 5000));
      fileState = await ai.files.get({ name: uploadResponse.name });
    }

    if (fileState.state === 'FAILED') {
      throw new Error('Video processing failed in Gemini.');
    }

    jobs.set(jobId, { status: 'generating_script', progress: 30 });
    sendProgress(jobId);

    const promptResponse = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: [
        {
          fileData: {
            fileUri: uploadResponse.uri,
            mimeType: uploadResponse.mimeType,
          },
        },
        {
          text: 'Provide a short, engaging recap script of this video in Myanmar (Burmese) language. The script should be around 3-4 sentences. Only output the Myanmar text, no other text.',
        },
      ],
    });

    const script = promptResponse.text?.trim() || 'ဗီဒီယိုကို အကျဉ်းချုပ်ပြသထားပါတယ်။';

    jobs.set(jobId, { status: 'generating_audio', progress: 50 });
    sendProgress(jobId);

    // 2. Generate audio from script using google-tts-api
    const sentences = script.split(/(?<=[။!?])/).filter(s => s.trim().length > 0);
    const audioBuffers: Buffer[] = [];
    
    // audioOption can be 'normal' or 'slow'
    const isSlow = audioOption === 'slow';

    for (const sentence of sentences) {
      if (sentence.trim().length === 0) continue;
      const chunks = sentence.match(/.{1,200}/g) || [];
      for (const chunk of chunks) {
        const base64Audio = await getAudioBase64(chunk, { lang: 'my', slow: isSlow, host: 'https://translate.google.com' });
        audioBuffers.push(Buffer.from(base64Audio, 'base64'));
      }
    }

    const combinedAudio = Buffer.concat(audioBuffers);
    audioPath = path.join(uploadDir, `${jobId}.mp3`);
    fs.writeFileSync(audioPath, combinedAudio);

    jobs.set(jobId, { status: 'processing_video', progress: 70 });
    sendProgress(jobId);

    // 3. Process video: zoom, color filter, remove original audio, add new audio
    
    let colorFilter = '';
    if (filterType === 'vintage') {
      colorFilter = 'colorchannelmixer=.393:.769:.189:0:.349:.686:.168:0:.272:.534:.131';
    } else if (filterType === 'vibrant') {
      colorFilter = 'eq=contrast=1.2:brightness=0.05:saturation=1.5';
    } else if (filterType === 'bw') {
      colorFilter = 'hue=s=0';
    } else {
      colorFilter = 'eq=contrast=1.0:brightness=0.0:saturation=1.0'; // Normal
    }

    // Crop 80% of the center and scale back to original size (ensure even dimensions)
    const videoFilter = `crop=iw*0.8:ih*0.8:iw*0.1:ih*0.1,scale=trunc(iw/2)*2:trunc(ih/2)*2,${colorFilter}`;

    await new Promise((resolve, reject) => {
      ffmpeg()
        .input(videoPath)
        .input(audioPath!)
        .videoFilters(videoFilter)
        .outputOptions([
          '-map 0:v:0', // Use video from first input
          '-map 1:a:0', // Use audio from second input
          '-c:v libx264',
          '-preset fast',
          '-crf 23',
          '-c:a aac',
          '-b:a 128k'
        ])
        .on('progress', (progress) => {
          if (progress.percent) {
            jobs.set(jobId, { status: 'processing_video', progress: 70 + (progress.percent * 0.25) });
            sendProgress(jobId);
          }
        })
        .on('end', () => {
          resolve(null);
        })
        .on('error', (err) => {
          console.error('FFmpeg error:', err);
          reject(err);
        })
        .save(outputPath);
    });

    jobs.set(jobId, { status: 'completed', progress: 100, result: `/api/download/${jobId}` });
    sendProgress(jobId);

  } catch (error: any) {
    console.error('Processing error:', error);
    jobs.set(jobId, { status: 'error', progress: 0, error: error.message || 'Unknown error' });
    sendProgress(jobId);
  } finally {
    // Cleanup
    if (fs.existsSync(videoPath)) fs.unlinkSync(videoPath);
    if (audioPath && fs.existsSync(audioPath)) fs.unlinkSync(audioPath);
    if (uploadResponse) {
      try {
        await ai.files.delete({ name: uploadResponse.name });
      } catch(e) {
        console.error('Failed to delete file from Gemini', e);
      }
    }
  }
}

app.post('/api/process', upload.single('video'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No video file provided' });
  }

  const filterType = req.body.filter || 'normal';
  const audioOption = req.body.audioOption || 'normal';
  const jobId = uuidv4();
  jobs.set(jobId, { status: 'queued', progress: 0 });

  processVideo(jobId, req.file.path, filterType, audioOption);

  res.json({ jobId });
});

app.get('/api/progress/:jobId', (req, res) => {
  const { jobId } = req.params;
  
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  if (!clients.has(jobId)) {
    clients.set(jobId, []);
  }
  clients.get(jobId)!.push(res);

  const job = jobs.get(jobId);
  if (job) {
    res.write(`data: ${JSON.stringify(job)}\n\n`);
  }

  req.on('close', () => {
    const jobClients = clients.get(jobId);
    if (jobClients) {
      clients.set(jobId, jobClients.filter(c => c !== res));
    }
  });
});

app.get('/api/download/:jobId', (req, res) => {
  const { jobId } = req.params;
  const filePath = path.join(uploadDir, `${jobId}_output.mp4`);
  
  if (fs.existsSync(filePath)) {
    res.download(filePath, 'recap_video.mp4');
  } else {
    res.status(404).send('File not found');
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static('dist'));
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
