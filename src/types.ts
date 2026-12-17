export type WeatherMood =
  | 'sunny'
  | 'cloudy'
  | 'rainy'
  | 'snowy'
  | 'heatwave'
  | 'cold'
  | 'night';

export interface WeatherTheme {
  id: WeatherMood;
  labelKo: string;
  labelEn: string;
  moodHeadline: string;
  moodDescription: string;
  musicDirection: string;
  bgImage: string;
  isDark: boolean;
  scrimClass: string;
  panelBgClass: string;
  panelBorderClass: string;
  subtleSurfaceClass: string;
  accentBgClass: string;
  accentTextClass: string;
  accentBorderClass: string;
  diaryLineColor: string;
  particleType: 'sun' | 'clouds' | 'rain' | 'snow' | 'none';
}

export interface Track {
  id: string;
  title: string;
  artist: string;
  album: string;
  releaseYear: number;
  itunesQuery: string;
  genre: string;
  isPriorityArtist: boolean;
  moods: WeatherMood[];
  reasons: Partial<Record<WeatherMood, string>> & { default: string };
  melonUrl: string;
  artworkUrl?: string;
  previewUrl?: string;
}

export interface DailyForecast {
  date: string;
  weatherCode: number;
  tempMax: number;
  tempMin: number;
  precipitationProbabilityMax: number;
}

export type LocationSourceType = 'geolocation' | 'searched' | 'default-seoul';

export interface WeatherData {
  locationName: string;
  country?: string;
  latitude: number;
  longitude: number;
  temperature: number;
  apparentTemperature: number;
  weatherCode: number;
  conditionLabel: string;
  mood: WeatherMood;
  isDay: boolean;
  precipitationProbability: number;
  humidity: number;
  windSpeed: number;
  tempMax: number;
  tempMin: number;
  dailyForecast: DailyForecast[];
  fetchedAt: string;
  sourceType: LocationSourceType;
}

export interface GeocodingResult {
  id: number;
  name: string;
  admin1?: string;
  country?: string;
  latitude: number;
  longitude: number;
}

export interface DailyArchiveEntry {
  dateKey: string;
  displayTitle: string;
  weatherSummary: string;
  mood?: WeatherMood;
  temperature?: number;
  locationName?: string;
  playlist: Track[];
  playlistSavedAt: string;
  diaryText?: string;
  diaryUpdatedAt?: string;
}

export interface CustomArtist {
  id: string;
  name: string;
  enabled: boolean;
  tracks: Track[];
  addedAt: string;
}
