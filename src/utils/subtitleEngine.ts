import type { SubtitleTemplateId, SubtitleWord } from '../types/studio';

export interface SubtitleChunk {
  id: string;
  start: number;
  end: number;
  words: SubtitleWord[];
}

export interface ActiveSubtitleState {
  chunk: SubtitleChunk | null;
  activeWordIndex: number;
  wordProgress: number; // 0..1 progress inside active word
}

export interface SubtitleTemplateMeta {
  id: SubtitleTemplateId;
  name: string;
  description: string;
  defaultPrimary: string;
  defaultAccent: string;
  defaultBg: string;
  defaultUppercase: boolean;
  defaultWordsPerLine: number;
}

export const SUBTITLE_TEMPLATES: SubtitleTemplateMeta[] = [
  {
    id: 'word-highlight',
    name: 'Word Highlight',
    description: 'Sorot kata aktif dengan kapsul warna dinamis',
    defaultPrimary: '#FFFFFF',
    defaultAccent: '#2A9D8F',
    defaultBg: 'rgba(15, 23, 42, 0.72)',
    defaultUppercase: false,
    defaultWordsPerLine: 3,
  },
  {
    id: 'pop-word',
    name: 'Pop Up Word',
    description: 'Kata muncul satu per satu dengan pantulan elastis',
    defaultPrimary: '#FFFFFF',
    defaultAccent: '#F59E0B',
    defaultBg: 'rgba(0, 0, 0, 0)',
    defaultUppercase: true,
    defaultWordsPerLine: 2,
  },
  {
    id: 'karaoke-sweep',
    name: 'Karaoke Sweep',
    description: 'Isian warna mengalir halus mengikuti ucapan kata',
    defaultPrimary: '#CBD5E1',
    defaultAccent: '#38BDF8',
    defaultBg: 'rgba(15, 23, 42, 0.55)',
    defaultUppercase: false,
    defaultWordsPerLine: 4,
  },
  {
    id: 'hormozi-bold',
    name: 'Impact Bold',
    description: 'Tipografi besar tegas bergaya kreator viral',
    defaultPrimary: '#FFFFFF',
    defaultAccent: '#FACC15',
    defaultBg: 'rgba(0, 0, 0, 0)',
    defaultUppercase: true,
    defaultWordsPerLine: 3,
  },
  {
    id: 'neon-pulse',
    name: 'Glow Accent',
    description: 'Kata aktif bercahaya lembut di atas kontras gelap',
    defaultPrimary: '#F8FAFC',
    defaultAccent: '#5EEAD4',
    defaultBg: 'rgba(15, 23, 42, 0.65)',
    defaultUppercase: false,
    defaultWordsPerLine: 3,
  },
  {
    id: 'minimal-editorial',
    name: 'Minimal Editorial',
    description: 'Bersih tanpa kotak latar, fokus pada keterbacaan',
    defaultPrimary: '#FFFFFF',
    defaultAccent: '#E2E8F0',
    defaultBg: 'rgba(0, 0, 0, 0)',
    defaultUppercase: false,
    defaultWordsPerLine: 4,
  },
  {
    id: 'boxed-dual',
    name: 'Boxed Card',
    description: 'Kartu subtitle solid dengan penekanan dua warna',
    defaultPrimary: '#F8FAFC',
    defaultAccent: '#FB7185',
    defaultBg: 'rgba(15, 23, 42, 0.88)',
    defaultUppercase: false,
    defaultWordsPerLine: 3,
  },
  {
    id: 'typewriter-bounce',
    name: 'Typewriter Reveal',
    description: 'Kata terbuka berurutan saat diucapkan',
    defaultPrimary: '#FFFFFF',
    defaultAccent: '#34D399',
    defaultBg: 'rgba(17, 24, 39, 0.78)',
    defaultUppercase: false,
    defaultWordsPerLine: 4,
  },
];

/**
 * Groups timed words into readable lines/chunks for vertical video screens.
 */
export function groupWordsIntoChunks(
  words: SubtitleWord[],
  wordsPerLine: number = 3,
  maxPauseGap: number = 0.65
): SubtitleChunk[] {
  if (!words || words.length === 0) return [];
  const limit = Math.max(1, Math.min(8, Math.round(wordsPerLine)));
  const sorted = [...words].sort((a, b) => a.start - b.start);

  const chunks: SubtitleChunk[] = [];
  let bucket: SubtitleWord[] = [];

  for (let i = 0; i < sorted.length; i++) {
    const w = sorted[i];
    const prev = bucket[bucket.length - 1];
    const gap = prev ? w.start - prev.end : 0;
    const prevEndsSentence = prev ? /[.!?]$/.test(prev.word) : false;

    if (bucket.length >= limit || (prev && (gap > maxPauseGap || prevEndsSentence))) {
      chunks.push({
        id: `chunk-${chunks.length}`,
        start: bucket[0].start,
        end: bucket[bucket.length - 1].end,
        words: bucket,
      });
      bucket = [];
    }
    bucket.push(w);
  }

  if (bucket.length > 0) {
    chunks.push({
      id: `chunk-${chunks.length}`,
      start: bucket[0].start,
      end: bucket[bucket.length - 1].end,
      words: bucket,
    });
  }

  return chunks;
}

/**
 * Finds the active subtitle chunk and exact active word progress at time `t`.
 */
export function getActiveSubtitleState(
  chunks: SubtitleChunk[],
  currentTime: number
): ActiveSubtitleState {
  if (!chunks || chunks.length === 0) {
    return { chunk: null, activeWordIndex: -1, wordProgress: 0 };
  }

  for (const chunk of chunks) {
    if (currentTime >= chunk.start - 0.04 && currentTime <= chunk.end + 0.08) {
      let activeIdx = chunk.words.findIndex(
        (w) => currentTime >= w.start && currentTime <= w.end
      );
      if (activeIdx === -1) {
        // Between words in the same chunk: highlight closest upcoming or previous word
        activeIdx = chunk.words.findIndex((w) => currentTime < w.start);
        if (activeIdx === -1) {
          activeIdx = chunk.words.length - 1;
        } else if (activeIdx > 0) {
          activeIdx = activeIdx - 1;
        }
      }

      const activeWord = chunk.words[activeIdx];
      const dur = Math.max(0.05, activeWord.end - activeWord.start);
      const wordProgress = Math.max(0, Math.min(1, (currentTime - activeWord.start) / dur));

      return {
        chunk,
        activeWordIndex: activeIdx,
        wordProgress,
      };
    }
  }

  return { chunk: null, activeWordIndex: -1, wordProgress: 0 };
}

function formatSrtTime(seconds: number): string {
  const safe = Math.max(0, seconds);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000);
  const pad = (n: number, len = 2) => String(n).padStart(len, '0');
  return `${pad(hrs)}:${pad(mins)}:${pad(secs)},${pad(ms, 3)}`;
}

export function exportToSRT(words: SubtitleWord[], wordsPerLine: number = 4): string {
  const chunks = groupWordsIntoChunks(words, wordsPerLine);
  return chunks
    .map((c, idx) => {
      const text = c.words.map((w) => w.word).join(' ');
      return `${idx + 1}\n${formatSrtTime(c.start)} --> ${formatSrtTime(c.end)}\n${text}`;
    })
    .join('\n\n');
}
