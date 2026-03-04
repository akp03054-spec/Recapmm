import ffmpeg from 'fluent-ffmpeg';
import ffmpegStatic from 'ffmpeg-static';
import { getAudioUrl } from 'google-tts-api';

console.log('ffmpeg path:', ffmpegStatic);
ffmpeg.setFfmpegPath(ffmpegStatic as string);

const url = getAudioUrl('မင်္ဂလာပါ', { lang: 'my', slow: false, host: 'https://translate.google.com' });
console.log('TTS URL:', url);
