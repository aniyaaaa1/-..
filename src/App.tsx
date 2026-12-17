import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArchiveSidebar } from './components/ArchiveSidebar';
import { CustomArtistPanel } from './components/CustomArtistPanel';
import { DiaryModal } from './components/DiaryModal';
import { DiaryPanel } from './components/DiaryPanel';
import { Header } from './components/Header';
import { MusicSection } from './components/MusicSection';
import { QrCodeCard } from './components/QrCodeCard';
import { WeatherBackdrop } from './components/WeatherBackdrop';
import { WeatherPanel } from './components/WeatherPanel';
import { WEATHER_THEMES } from './data/themes';
import { CURATED_TRACKS, getTracksForMood } from './data/tracks';
import {
  applyCachedMetadata,
  hydrateTracksArtwork,
  searchArtistTracks,
  type ArtworkMeta,
} from './services/music';
import { DEFAULT_SEOUL, fetchWeatherForecast } from './services/weather';
import type {
  CustomArtist,
  DailyArchiveEntry,
  GeocodingResult,
  LocationSourceType,
  Track,
  WeatherData,
  WeatherMood,
} from './types';

const STORAGE_KEYS = {
  PLAYLIST: 'wm_current_playlist_v1',
  FAVORITES: 'wm_favorites_v1',
  ARCHIVES: 'wm_daily_archives_v1',
  CUSTOM_ARTISTS: 'wm_custom_artists_v1',
};

function getDateKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;
}

function formatDateTitle(dateKey: string): string {
  const weekdays = ['일', '월', '화', '수', '목', '금', '토'];
  return `${dateKey} (${weekdays[new Date(`${dateKey}T00:00:00`).getDay()]})`;
}

function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [now, setNow] = useState(() => new Date());
  const todayKey = useMemo(() => getDateKey(now), [now]);

  const [coords, setCoords] = useState<{
    lat: number;
    lon: number;
    explicitName?: string;
    country?: string;
    sourceType: LocationSourceType;
  } | null>(null);
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [loadingWeather, setLoadingWeather] = useState(true);
  const [weatherError, setWeatherError] = useState<string | null>(null);
  const [geoNotice, setGeoNotice] = useState<string | null>(null);

  const [manualMood, setManualMood] = useState<WeatherMood | null>(null);
  const activeMood: WeatherMood = manualMood ?? weather?.mood ?? 'sunny';
  const theme = WEATHER_THEMES[activeMood];

  const [artworkMap, setArtworkMap] = useState<Record<string, ArtworkMeta>>({});

  const [playlist, setPlaylist] = useState<Track[]>(() => {
    const saved = readLocalJson<Track[] | null>(STORAGE_KEYS.PLAYLIST, null);
    return saved && saved.length > 0
      ? applyCachedMetadata(saved)
      : applyCachedMetadata(getTracksForMood('sunny'));
  });
  const [hasCustomPlaylist, setHasCustomPlaylist] = useState(() => {
    const saved = readLocalJson<Track[] | null>(STORAGE_KEYS.PLAYLIST, null);
    return !!(saved && saved.length > 0);
  });

  const [favorites, setFavorites] = useState<Track[]>(() =>
    applyCachedMetadata(readLocalJson<Track[]>(STORAGE_KEYS.FAVORITES, [])),
  );
  const [archives, setArchives] = useState<DailyArchiveEntry[]>(() =>
    readLocalJson<DailyArchiveEntry[]>(STORAGE_KEYS.ARCHIVES, []),
  );
  const [customArtists, setCustomArtists] = useState<CustomArtist[]>(() =>
    readLocalJson<CustomArtist[]>(STORAGE_KEYS.CUSTOM_ARTISTS, []),
  );
  const [addingArtist, setAddingArtist] = useState(false);
  const [artistError, setArtistError] = useState<string | null>(null);

  const [activeArchiveTitle, setActiveArchiveTitle] = useState<string | null>(null);
  const [activeArchiveDate, setActiveArchiveDate] = useState(() => getDateKey());
  const [diaryText, setDiaryText] = useState(() => {
    const savedArchives = readLocalJson<DailyArchiveEntry[]>(STORAGE_KEYS.ARCHIVES, []);
    const key = getDateKey();
    return savedArchives.find((a) => a.dateKey === key)?.diaryText ?? '';
  });
  const [justSavedDiary, setJustSavedDiary] = useState(false);

  const [selectedTrack, setSelectedTrack] = useState<Track | null>(() => playlist[0] ?? null);
  const [playingTrackId, setPlayingTrackId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [mobileTab, setMobileTab] = useState<'main' | 'archive' | 'diary'>('main');
  const [toast, setToast] = useState<string | null>(null);
  const [modalEntry, setModalEntry] = useState<DailyArchiveEntry | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    setTimeout(() => {
      setToast((curr) => (curr === message ? null : curr));
    }, 3200);
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.PLAYLIST, JSON.stringify(playlist));
    } catch {
      // Ignore storage quota errors
    }
  }, [playlist]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.FAVORITES, JSON.stringify(favorites));
    } catch {
      // Ignore storage quota errors
    }
  }, [favorites]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.ARCHIVES, JSON.stringify(archives));
    } catch {
      // Ignore storage quota errors
    }
  }, [archives]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.CUSTOM_ARTISTS, JSON.stringify(customArtists));
    } catch {
      // Ignore storage quota errors
    }
  }, [customArtists]);

  const enrichWithArtwork = useCallback(
    (tracks: Track[]): Track[] =>
      tracks.map((track) => {
        const meta = artworkMap[track.id];
        return meta
          ? {
              ...track,
              artworkUrl: track.artworkUrl || meta.artworkUrl,
              previewUrl: track.previewUrl || meta.previewUrl,
            }
          : track;
      }),
    [artworkMap],
  );

  useEffect(() => {
    const moodTracks = getTracksForMood(activeMood);
    const seen = new Set<string>();
    const toHydrate: Track[] = [];
    for (const track of [...moodTracks, ...playlist, ...CURATED_TRACKS]) {
      if (!seen.has(track.id)) {
        seen.add(track.id);
        toHydrate.push(track);
      }
    }
    hydrateTracksArtwork(toHydrate, (map) => {
      setArtworkMap((prev) => ({ ...prev, ...map }));
    });
  }, [activeMood]);

  const recommendations = useMemo(() => {
    const moodTracks = getTracksForMood(activeMood);
    const customTracks = customArtists
      .filter((a) => a.enabled)
      .flatMap((a) => a.tracks.slice(0, 3));
    const seen = new Set<string>();
    const combined: Track[] = [];
    for (const track of [...customTracks, ...moodTracks]) {
      const key = `${track.artist.toLowerCase()}::${track.title.toLowerCase()}`;
      if (!seen.has(key)) {
        seen.add(key);
        combined.push(track);
      }
    }
    return enrichWithArtwork(applyCachedMetadata(combined));
  }, [activeMood, customArtists, enrichWithArtwork]);

  const enrichedPlaylist = useMemo(() => enrichWithArtwork(playlist), [playlist, enrichWithArtwork]);
  const enrichedFavorites = useMemo(
    () => enrichWithArtwork(favorites),
    [favorites, enrichWithArtwork],
  );
  const enrichedSelectedTrack = useMemo(
    () => (selectedTrack ? enrichWithArtwork([selectedTrack])[0] : null),
    [selectedTrack, enrichWithArtwork],
  );

  const requestGeolocation = useCallback(() => {
    setLoadingWeather(true);
    setWeatherError(null);
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setGeoNotice(null);
          setCoords({
            lat: pos.coords.latitude,
            lon: pos.coords.longitude,
            sourceType: 'geolocation',
          });
        },
        () => {
          setGeoNotice(
            '위치 접근이 거부되어 기본 지역(서울) 날씨를 조회했습니다. 원하는 도시를 직접 검색할 수 있습니다.',
          );
          setCoords({
            lat: DEFAULT_SEOUL.latitude,
            lon: DEFAULT_SEOUL.longitude,
            explicitName: DEFAULT_SEOUL.locationName,
            country: DEFAULT_SEOUL.country,
            sourceType: 'default-seoul',
          });
        },
        { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 },
      );
    } else {
      setGeoNotice('브라우저가 위치 정보를 지원하지 않아 기본 지역(서울) 날씨를 표시합니다.');
      setCoords({
        lat: DEFAULT_SEOUL.latitude,
        lon: DEFAULT_SEOUL.longitude,
        explicitName: DEFAULT_SEOUL.locationName,
        country: DEFAULT_SEOUL.country,
        sourceType: 'default-seoul',
      });
    }
  }, []);

  useEffect(() => {
    requestGeolocation();
  }, [requestGeolocation]);

  const loadWeather = useCallback(async () => {
    if (!coords) return;
    setLoadingWeather(true);
    setWeatherError(null);
    try {
      const data = await fetchWeatherForecast(coords.lat, coords.lon, {
        explicitName: coords.explicitName,
        country: coords.country,
        sourceType: coords.sourceType,
      });
      setWeather(data);
      if (!hasCustomPlaylist && !manualMood && !activeArchiveTitle) {
        const nextTracks = applyCachedMetadata(getTracksForMood(data.mood));
        setPlaylist(nextTracks);
        setSelectedTrack(nextTracks[0] ?? null);
      }
    } catch (err) {
      setWeatherError(err instanceof Error ? err.message : '날씨 API 연결에 실패했습니다.');
    } finally {
      setLoadingWeather(false);
    }
  }, [coords, hasCustomPlaylist, manualMood, activeArchiveTitle]);

  useEffect(() => {
    loadWeather();
  }, [loadWeather]);

  useEffect(() => {
    if (!coords) return;
    const timer = setInterval(() => {
      loadWeather();
    }, 600000);
    return () => clearInterval(timer);
  }, [coords, loadWeather]);

  const handleSelectMoodOverride = (mood: WeatherMood | null) => {
    setManualMood(mood);
    setActiveArchiveTitle(null);
    const targetMood = mood ?? weather?.mood ?? 'sunny';
    const nextTracks = enrichWithArtwork(applyCachedMetadata(getTracksForMood(targetMood)));
    setPlaylist(nextTracks);
    setHasCustomPlaylist(false);
    setSelectedTrack(nextTracks[0] ?? null);
  };

  const handleSelectCity = (city: GeocodingResult) => {
    setGeoNotice(null);
    setManualMood(null);
    setHasCustomPlaylist(false);
    setActiveArchiveTitle(null);
    setCoords({
      lat: city.latitude,
      lon: city.longitude,
      explicitName: city.name,
      country: city.country,
      sourceType: 'searched',
    });
  };

  const handleTogglePlayPreview = (track: Track) => {
    const resolved = enrichWithArtwork([track])[0];
    if (!resolved.previewUrl) return;
    if (!audioRef.current) {
      audioRef.current = new Audio();
      audioRef.current.addEventListener('ended', () => setPlayingTrackId(null));
    }
    if (playingTrackId === resolved.id) {
      audioRef.current.pause();
      setPlayingTrackId(null);
    } else {
      audioRef.current.src = resolved.previewUrl;
      audioRef.current.play().catch(() => setPlayingTrackId(null));
      setPlayingTrackId(resolved.id);
      setSelectedTrack(resolved);
    }
  };

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const handleAddToPlaylist = (track: Track) => {
    const resolved = enrichWithArtwork([track])[0];
    setPlaylist((prev) => {
      if (prev.some((t) => t.id === resolved.id)) {
        showToast(`'${resolved.title}' 곡은 이미 플레이리스트에 있습니다.`);
        return prev;
      }
      showToast(`'${resolved.title}' 곡을 플레이리스트에 추가했습니다.`);
      return [...prev, resolved];
    });
    setHasCustomPlaylist(true);
  };

  const handleRemoveFromPlaylist = (id: string) => {
    setPlaylist((prev) => prev.filter((t) => t.id !== id));
    setHasCustomPlaylist(true);
  };

  const handleMovePlaylistItem = (index: number, direction: 'up' | 'down') => {
    setPlaylist((prev) => {
      const next = [...prev];
      const targetIdx = direction === 'up' ? index - 1 : index + 1;
      if (targetIdx < 0 || targetIdx >= next.length) return prev;
      const [moved] = next.splice(index, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
    setHasCustomPlaylist(true);
  };

  const handleShufflePlaylist = () => {
    const pool = [...CURATED_TRACKS];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const next = enrichWithArtwork(applyCachedMetadata(pool.slice(0, 12)));
    setPlaylist(next);
    setSelectedTrack(next[0] ?? null);
    setHasCustomPlaylist(true);
    setActiveArchiveTitle(null);
    showToast('새로운 랜덤 추천 플레이리스트 12곡을 구성했습니다.');
  };

  const handleResetToMoodPlaylist = () => {
    const next = enrichWithArtwork(applyCachedMetadata(getTracksForMood(activeMood)));
    setPlaylist(next);
    setSelectedTrack(next[0] ?? null);
    setHasCustomPlaylist(false);
    setActiveArchiveTitle(null);
    showToast(`${theme.labelKo} 날씨 추천곡으로 플레이리스트를 재구성했습니다.`);
  };

  const handleToggleFavorite = (track: Track) => {
    const resolved = enrichWithArtwork([track])[0];
    setFavorites((prev) =>
      prev.some((t) => t.id === resolved.id)
        ? prev.filter((t) => t.id !== resolved.id)
        : [resolved, ...prev],
    );
  };

  const handleSaveTodayPlaylist = () => {
    const key = todayKey;
    const title = formatDateTitle(key);
    const snapshot = enrichWithArtwork(playlist);
    const summary = weather
      ? `${weather.locationName} · ${theme.labelKo} ${weather.temperature}°C`
      : `${theme.labelKo} 테마`;

    setArchives((prev) => {
      const existing = prev.find((a) => a.dateKey === key);
      const entry: DailyArchiveEntry = {
        dateKey: key,
        displayTitle: title,
        weatherSummary: summary,
        mood: activeMood,
        temperature: weather?.temperature,
        locationName: weather?.locationName,
        playlist: snapshot,
        playlistSavedAt: new Date().toISOString(),
        diaryText: existing?.diaryText,
        diaryUpdatedAt: existing?.diaryUpdatedAt,
      };
      return [entry, ...prev.filter((a) => a.dateKey !== key)].sort((a, b) =>
        b.dateKey.localeCompare(a.dateKey),
      );
    });

    setActiveArchiveTitle(title);
    showToast(`${title} 플레이리스트를 왼쪽 보관함에 저장했습니다.`);
  };

  const handleSaveDiary = () => {
    const key = activeArchiveDate || todayKey;
    const title = formatDateTitle(key);
    const timestamp = new Date().toISOString();
    const summary = weather
      ? `${weather.locationName} · ${theme.labelKo} ${weather.temperature}°C`
      : `${theme.labelKo} 테마`;

    setArchives((prev) => {
      const existing = prev.find((a) => a.dateKey === key);
      const entry: DailyArchiveEntry = {
        dateKey: key,
        displayTitle: existing?.displayTitle || title,
        weatherSummary: existing?.weatherSummary || summary,
        mood: existing?.mood || activeMood,
        temperature: existing?.temperature ?? weather?.temperature,
        locationName: existing?.locationName ?? weather?.locationName,
        playlist:
          existing && existing.playlist.length > 0
            ? existing.playlist
            : enrichWithArtwork(playlist),
        playlistSavedAt: existing?.playlistSavedAt || timestamp,
        diaryText,
        diaryUpdatedAt: timestamp,
      };
      return [entry, ...prev.filter((a) => a.dateKey !== key)].sort((a, b) =>
        b.dateKey.localeCompare(a.dateKey),
      );
    });

    setJustSavedDiary(true);
    setTimeout(() => setJustSavedDiary(false), 2200);
    showToast(`${title} 아래 'Diary' 항목에 일기를 저장했습니다.`);
  };

  const handleSelectArchivePlaylist = (entry: DailyArchiveEntry) => {
    const restored = enrichWithArtwork(applyCachedMetadata(entry.playlist));
    setPlaylist(restored);
    setSelectedTrack(restored[0] ?? null);
    setActiveArchiveTitle(entry.displayTitle);
    setHasCustomPlaylist(true);
    if (entry.mood) setManualMood(entry.mood);
    setActiveArchiveDate(entry.dateKey);
    setDiaryText(entry.diaryText ?? '');
    setMobileTab('main');
  };

  const handleSelectArchiveDiary = (entry: DailyArchiveEntry) => {
    setActiveArchiveDate(entry.dateKey);
    setDiaryText(entry.diaryText ?? '');
    setModalEntry({
      ...entry,
      playlist: enrichWithArtwork(applyCachedMetadata(entry.playlist)),
    });
  };

  const handleDeleteArchive = (dateKey: string) => {
    setArchives((prev) => prev.filter((a) => a.dateKey !== dateKey));
    if (activeArchiveDate === dateKey) {
      setActiveArchiveDate(todayKey);
      setDiaryText('');
    }
    showToast('보관된 항목을 삭제했습니다.');
  };

  const handleAddArtist = async (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setArtistError(null);
    if (customArtists.some((a) => a.name.toLowerCase() === trimmed.toLowerCase())) {
      setArtistError(`'${trimmed}' 가수는 이미 목록에 추가되어 있습니다.`);
      return;
    }
    setAddingArtist(true);
    try {
      const tracks = await searchArtistTracks(trimmed);
      if (tracks.length === 0) {
        setArtistError(
          `'${trimmed}' 가수의 실제 발매곡을 찾지 못했습니다. 정확한 가수 이름을 입력해 주세요.`,
        );
        return;
      }
      const nextArtist: CustomArtist = {
        id: `artist-${Date.now()}`,
        name: tracks[0]?.artist || trimmed,
        enabled: true,
        tracks,
        addedAt: new Date().toISOString(),
      };
      setCustomArtists((prev) => [nextArtist, ...prev]);
      showToast(`'${nextArtist.name}' 가수를 내 추천 목록에 추가했습니다.`);
    } catch {
      setArtistError('가수 정보를 조회하는 중 오류가 발생했습니다.');
    } finally {
      setAddingArtist(false);
    }
  };

  const handleToggleArtistEnabled = (id: string) => {
    setCustomArtists((prev) =>
      prev.map((a) => (a.id === id ? { ...a, enabled: !a.enabled } : a)),
    );
  };

  const handleRemoveArtist = (id: string) => {
    setCustomArtists((prev) => prev.filter((a) => a.id !== id));
    showToast('가수를 목록에서 삭제했습니다.');
  };

  const activeArchiveEntry = archives.find((a) => a.dateKey === activeArchiveDate);

  return (
    <div id="top" className="relative min-h-screen flex flex-col">
      <WeatherBackdrop theme={theme} />

      <Header
        theme={theme}
        weather={weather}
        activeMood={activeMood}
        now={now}
        playingTrackId={playingTrackId}
        onSelectTrack={(track) => {
          setSelectedTrack(track);
          setMobileTab('main');
        }}
        onAddToPlaylist={handleAddToPlaylist}
        onTogglePlayPreview={handleTogglePlayPreview}
      />

      <div className="xl:hidden relative z-20 max-w-[1440px] w-full mx-auto px-4 pt-4">
        <div
          className={`grid grid-cols-3 gap-1 p-1 rounded-xl ${
            theme.isDark
              ? 'bg-slate-900/80 border border-slate-700'
              : 'bg-white/80 border border-white'
          }`}
        >
          <button
            type="button"
            onClick={() => setMobileTab('main')}
            className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              mobileTab === 'main' ? theme.accentBgClass : ''
            }`}
          >
            날씨 &amp; 음악
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('archive')}
            className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              mobileTab === 'archive' ? theme.accentBgClass : ''
            }`}
          >
            보관함 · 가수 ({archives.length})
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('diary')}
            className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              mobileTab === 'diary' ? theme.accentBgClass : ''
            }`}
          >
            Diary
          </button>
        </div>
      </div>

      <main className="relative z-10 flex-1 max-w-[1440px] w-full mx-auto px-4 md:px-6 py-5 md:py-6">
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          <div
            className={`xl:col-span-3 xl:sticky xl:top-20 xl:max-h-[calc(100vh-6rem)] xl:overflow-y-auto xl:pr-1 flex flex-col gap-5 ${
              mobileTab === 'archive' ? 'flex' : 'hidden xl:flex'
            }`}
          >
            <ArchiveSidebar
              theme={theme}
              archives={archives}
              activeArchiveDate={activeArchiveDate}
              favorites={enrichedFavorites}
              onSelectArchivePlaylist={handleSelectArchivePlaylist}
              onSelectArchiveDiary={handleSelectArchiveDiary}
              onDeleteArchive={handleDeleteArchive}
              onSaveTodayPlaylist={handleSaveTodayPlaylist}
              onAddTrackToPlaylist={handleAddToPlaylist}
              onToggleFavorite={handleToggleFavorite}
              onSelectTrack={(track) => {
                setSelectedTrack(track);
                setMobileTab('main');
              }}
            />
            <CustomArtistPanel
              theme={theme}
              customArtists={customArtists}
              addingArtist={addingArtist}
              artistError={artistError}
              onAddArtist={handleAddArtist}
              onToggleArtistEnabled={handleToggleArtistEnabled}
              onRemoveArtist={handleRemoveArtist}
              onAddTrackToPlaylist={handleAddToPlaylist}
              onSelectTrack={(track) => {
                setSelectedTrack(track);
                setMobileTab('main');
              }}
            />
          </div>

          <div
            className={`xl:col-span-6 flex flex-col gap-5 ${
              mobileTab === 'main' ? 'flex' : 'hidden xl:flex'
            }`}
          >
            <WeatherPanel
              theme={theme}
              weather={weather}
              loading={loadingWeather}
              error={weatherError}
              geoNotice={geoNotice}
              onRetryWeather={loadWeather}
              onRequestGeolocation={requestGeolocation}
              onSelectCity={handleSelectCity}
            />
            <MusicSection
              theme={theme}
              activeMood={activeMood}
              manualMood={manualMood}
              liveMood={weather?.mood ?? null}
              onSelectMoodOverride={handleSelectMoodOverride}
              recommendations={recommendations}
              playlist={enrichedPlaylist}
              favorites={enrichedFavorites}
              selectedTrack={enrichedSelectedTrack}
              playingTrackId={playingTrackId}
              activeArchiveTitle={activeArchiveTitle}
              onSelectTrack={setSelectedTrack}
              onTogglePlayPreview={handleTogglePlayPreview}
              onToggleFavorite={handleToggleFavorite}
              onAddToPlaylist={handleAddToPlaylist}
              onRemoveFromPlaylist={handleRemoveFromPlaylist}
              onMovePlaylistItem={handleMovePlaylistItem}
              onShufflePlaylist={handleShufflePlaylist}
              onResetToMoodPlaylist={handleResetToMoodPlaylist}
              onSaveTodayPlaylist={handleSaveTodayPlaylist}
            />
            <div className="xl:hidden">
              <QrCodeCard theme={theme} />
            </div>
          </div>

          <div
            className={`xl:col-span-3 xl:sticky xl:top-20 xl:max-h-[calc(100vh-6rem)] xl:overflow-y-auto xl:pr-1 flex flex-col gap-5 ${
              mobileTab === 'diary' ? 'flex' : 'hidden xl:flex'
            }`}
          >
            <DiaryPanel
              theme={theme}
              activeDateDisplay={formatDateTitle(activeArchiveDate)}
              weatherLabel={theme.labelKo}
              temperature={weather?.temperature ?? null}
              selectedTrack={enrichedSelectedTrack}
              diaryText={diaryText}
              onChangeDiaryText={setDiaryText}
              onSaveDiary={handleSaveDiary}
              justSaved={justSavedDiary}
              lastSavedAt={activeArchiveEntry?.diaryUpdatedAt}
            />
            <QrCodeCard theme={theme} />
          </div>
        </div>
      </main>

      <footer
        className={`relative z-10 border-t backdrop-blur-md transition-colors ${
          theme.isDark
            ? 'bg-slate-950/75 border-slate-800/80 text-slate-300'
            : 'bg-white/75 border-white/80 text-slate-700'
        }`}
      >
        <div className="max-w-[1440px] mx-auto px-4 md:px-6 py-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-semibold">Weather &amp; Music</span>
            <span>·</span>
            <span>기상 데이터: Open-Meteo API</span>
            <span>·</span>
            <span>앨범 커버 &amp; 미리듣기: Apple iTunes Search API</span>
            <span>·</span>
            <span>곡 상세 연결: Melon 검색</span>
          </div>
          <div className="flex items-center gap-3 tabular-nums">
            <span>
              날씨 갱신:{' '}
              {weather
                ? new Date(weather.fetchedAt).toLocaleTimeString('ko-KR', {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })
                : '대기 중'}
            </span>
            <span>·</span>
            <span>브라우저 localStorage 저장 지원</span>
          </div>
        </div>
      </footer>

      <DiaryModal
        entry={modalEntry}
        theme={theme}
        onClose={() => setModalEntry(null)}
        onEditDiary={(entry) => {
          setActiveArchiveDate(entry.dateKey);
          setDiaryText(entry.diaryText ?? '');
          setModalEntry(null);
          setMobileTab('diary');
        }}
      />

      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl text-xs font-medium shadow-xl border ${
            theme.isDark
              ? 'bg-slate-900 text-slate-100 border-slate-700'
              : 'bg-slate-900 text-white border-slate-800'
          }`}
        >
          {toast}
        </div>
      )}
    </div>
  );
}
