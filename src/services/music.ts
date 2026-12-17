import { CURATED_TRACKS, getMelonUrl } from '../data/tracks';
import type { Track, WeatherMood } from '../types';

const ARTWORK_CACHE_KEY = 'wm_itunes_artwork_cache_v2';

export interface ArtworkMeta {
  artworkUrl?: string;
  previewUrl?: string;
  album?: string;
  releaseYear?: number;
}

function readArtworkCache(): Record<string, ArtworkMeta> {
  try {
    const raw = localStorage.getItem(ARTWORK_CACHE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, ArtworkMeta>) : {};
  } catch {
    return {};
  }
}

function writeArtworkCache(cache: Record<string, ArtworkMeta>): void {
  try {
    localStorage.setItem(ARTWORK_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Ignore storage quota errors
  }
}

function upgradeArtworkUrl(url?: string): string | undefined {
  if (!url) return undefined;
  return url.replace(/100x100bb\.jpg$/i, '600x600bb.jpg');
}

async function fetchTrackArtwork(query: string, trackId?: string): Promise<ArtworkMeta | null> {
  const cache = readArtworkCache();
  const key = trackId || query.toLowerCase();
  if (cache[key]?.artworkUrl) {
    return cache[key];
  }

  try {
    const songParams = new URLSearchParams({
      term: query,
      entity: 'song',
      limit: '5',
    });
    const res = await fetch(`https://itunes.apple.com/search?${songParams.toString()}`);
    if (!res.ok) return null;

    const json = await res.json();
    let item = json?.results?.[0];

    if (!item) {
      const albumParams = new URLSearchParams({
        term: query,
        entity: 'album',
        limit: '3',
      });
      const albumRes = await fetch(`https://itunes.apple.com/search?${albumParams.toString()}`);
      if (albumRes.ok) {
        const albumJson = await albumRes.json();
        item = albumJson?.results?.[0];
      }
    }

    if (!item) return null;

    const meta: ArtworkMeta = {
      artworkUrl: upgradeArtworkUrl(item.artworkUrl100),
      previewUrl: item.previewUrl,
      album: item.collectionName,
      releaseYear: item.releaseDate ? new Date(item.releaseDate).getFullYear() : undefined,
    };

    cache[key] = meta;
    writeArtworkCache(cache);
    return meta;
  } catch {
    return null;
  }
}

export function applyCachedMetadata(tracks: Track[]): Track[] {
  const cache = readArtworkCache();
  return tracks.map((track) => {
    const meta = cache[track.id] || cache[track.itunesQuery.toLowerCase()];
    if (!meta) return track;
    return {
      ...track,
      artworkUrl: track.artworkUrl || meta.artworkUrl,
      previewUrl: track.previewUrl || meta.previewUrl,
    };
  });
}

export async function hydrateTracksArtwork(
  tracks: Track[],
  onProgress: (map: Record<string, ArtworkMeta>) => void,
): Promise<void> {
  const cache = readArtworkCache();
  const resultMap: Record<string, ArtworkMeta> = {};
  const pending: Track[] = [];

  for (const track of tracks) {
    const cached = cache[track.id];
    if (cached?.artworkUrl) {
      resultMap[track.id] = cached;
    } else {
      pending.push(track);
    }
  }

  if (Object.keys(resultMap).length > 0) {
    onProgress({ ...resultMap });
  }

  for (let i = 0; i < pending.length; i += 6) {
    const batch = pending.slice(i, i + 6);
    await Promise.all(
      batch.map(async (track) => {
        const meta = await fetchTrackArtwork(track.itunesQuery, track.id);
        if (meta) {
          resultMap[track.id] = meta;
        }
      }),
    );
    onProgress({ ...resultMap });
  }
}

export async function searchMusicTracks(
  query: string,
  activeMood: WeatherMood,
): Promise<{ results: Track[]; usedRemoteApi: boolean; note?: string }> {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return { results: [], usedRemoteApi: false };
  }

  const localMatches = applyCachedMetadata(
    CURATED_TRACKS.filter(
      (t) =>
        t.title.toLowerCase().includes(normalized) ||
        t.artist.toLowerCase().includes(normalized) ||
        t.album.toLowerCase().includes(normalized),
    ),
  );

  try {
    const params = new URLSearchParams({
      term: query.trim(),
      entity: 'song',
      limit: '12',
    });
    const res = await fetch(`https://itunes.apple.com/search?${params.toString()}`);
    if (!res.ok) throw new Error('iTunes search unavailable');

    const json = await res.json();
    const remoteItems = (json.results || [])
      .filter((item: { trackName?: string; artistName?: string }) => item.trackName && item.artistName)
      .map(
        (item: {
          trackId: number;
          trackName: string;
          artistName: string;
          collectionName?: string;
          releaseDate?: string;
          artworkUrl100?: string;
          previewUrl?: string;
          primaryGenreName?: string;
        }): Track => ({
          id: `itunes-${item.trackId}`,
          title: item.trackName,
          artist: item.artistName,
          album: item.collectionName || 'Single',
          releaseYear: item.releaseDate ? new Date(item.releaseDate).getFullYear() : 2024,
          itunesQuery: `${item.artistName} ${item.trackName}`,
          moods: [activeMood],
          reasons: {
            default: `${item.artistName}의 실제 발매곡으로, 검색 결과에서 바로 플레이리스트에 추가하거나 멜론에서 확인할 수 있습니다.`,
          },
          artworkUrl: upgradeArtworkUrl(item.artworkUrl100),
          previewUrl: item.previewUrl,
          melonUrl: getMelonUrl(item.artistName, item.trackName),
          genre: item.primaryGenreName || 'Music',
          isPriorityArtist: false,
        }),
      );

    const seen = new Set(localMatches.map((t) => `${t.artist.toLowerCase()}::${t.title.toLowerCase()}`));
    const combined = [...localMatches];

    for (const item of remoteItems) {
      const key = `${item.artist.toLowerCase()}::${item.title.toLowerCase()}`;
      if (!seen.has(key)) {
        seen.add(key);
        combined.push(item);
      }
    }

    return { results: combined, usedRemoteApi: true };
  } catch {
    return {
      results: localMatches,
      usedRemoteApi: false,
      note: '외부 음악 검색 API 연결이 원활하지 않아 검증된 로컬 음악 카탈로그에서 검색했습니다.',
    };
  }
}

const MOOD_REASON_SUFFIX: Record<WeatherMood, string> = {
  sunny: '맑고 화창한 날씨의 기분 좋은 분위기와 잘 어울려 추천 목록에 함께 담았습니다.',
  cloudy: '구름 낀 차분한 하늘 아래 감성적인 여운을 더해줄 트랙으로 추천합니다.',
  rainy: '비 내리는 날의 서정적인 공기와 자연스럽게 스며드는 곡입니다.',
  snowy: '눈이 내리는 포근한 날 따뜻한 온기를 보태줄 감성 곡입니다.',
  heatwave: '무더운 날씨 속에서 시원한 기분 전환을 도와줄 추천곡입니다.',
  cold: '쌀쌀한 공기 속에서 마음을 따뜻하게 감싸줄 감성 트랙입니다.',
  night: '깊은 밤의 고요한 무드와 잘 어우러져 추천 목록에 담았습니다.',
};

export async function searchArtistTracks(artistQuery: string): Promise<Track[]> {
  const trimmed = artistQuery.trim();
  if (!trimmed) return [];

  const lower = trimmed.toLowerCase();
  const localArtistMatches = applyCachedMetadata(
    CURATED_TRACKS.filter((t) => t.artist.toLowerCase().includes(lower)),
  );

  try {
    const params = new URLSearchParams({
      term: trimmed,
      entity: 'song',
      attribute: 'artistTerm',
      limit: '10',
    });
    const res = await fetch(`https://itunes.apple.com/search?${params.toString()}`);
    if (!res.ok) throw new Error('iTunes artist search failed');

    const json = await res.json();
    const items = Array.isArray(json.results) ? json.results : [];
    const seenTitles = new Set(localArtistMatches.map((t) => t.title.toLowerCase()));
    const combined = [...localArtistMatches];

    for (const item of items) {
      if (!item.trackName || !item.artistName) continue;
      const titleKey = String(item.trackName).toLowerCase();
      if (seenTitles.has(titleKey)) continue;
      seenTitles.add(titleKey);

      const reasons: Track['reasons'] = {
        sunny: `${item.artistName}의 실제 발매곡으로, ${MOOD_REASON_SUFFIX.sunny}`,
        cloudy: `${item.artistName}의 실제 발매곡으로, ${MOOD_REASON_SUFFIX.cloudy}`,
        rainy: `${item.artistName}의 실제 발매곡으로, ${MOOD_REASON_SUFFIX.rainy}`,
        snowy: `${item.artistName}의 실제 발매곡으로, ${MOOD_REASON_SUFFIX.snowy}`,
        heatwave: `${item.artistName}의 실제 발매곡으로, ${MOOD_REASON_SUFFIX.heatwave}`,
        cold: `${item.artistName}의 실제 발매곡으로, ${MOOD_REASON_SUFFIX.cold}`,
        night: `${item.artistName}의 실제 발매곡으로, ${MOOD_REASON_SUFFIX.night}`,
        default: `직접 추가하신 가수 ${item.artistName}의 실제 발매곡입니다.`,
      };

      combined.push({
        id: `custom-${item.trackId}`,
        title: item.trackName,
        artist: item.artistName,
        album: item.collectionName || 'Single',
        releaseYear: item.releaseDate ? new Date(item.releaseDate).getFullYear() : 2024,
        itunesQuery: `${item.artistName} ${item.trackName}`,
        moods: ['sunny', 'cloudy', 'rainy', 'snowy', 'heatwave', 'cold', 'night'],
        reasons,
        artworkUrl: upgradeArtworkUrl(item.artworkUrl100),
        previewUrl: item.previewUrl,
        melonUrl: getMelonUrl(item.artistName, item.trackName),
        genre: item.primaryGenreName || 'Music',
        isPriorityArtist: true,
      });

      if (combined.length >= 6) break;
    }

    return combined;
  } catch {
    return localArtistMatches;
  }
}
