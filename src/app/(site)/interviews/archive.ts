export interface ArchivePlaylist {
  id: string;
  name: string;
}

export const RAMADAN_ARCHIVE: ArchivePlaylist = {
  id: "ramadan",
  name: "رمضان على قناة البلاغ",
};

const RAMADAN_SERIES = [
  "رمضان يرتّبنا",
  "فتاوي رمضانية",
  "مواعظ رمضانية",
  "هدايات القرآن",
  "مجالس القرآن في ليالي رمضان",
  "في رحاب القرآن الكريم",
  "كيف نقرأ القرآن",
  "القرآن الكريم",
  "صلاة التراويح من جامع المنزه - أريانة",
  "📡 بث مباشر | صلاة التهجد من جامع المنزه - أريانة",
  RAMADAN_ARCHIVE.name,
];

const POLITICS_PLAYLIST_ID = "c6269b22-f818-4a43-8fa2-3dd5750d7fbf";
const MARZOUKI_PLAYLIST_ID = "183c3e46-b99d-489f-9109-306dbdbea4c8";
const MARZOUKI_LEGACY_ID = "bcdf737d-2c1a-4e5d-a1b9-ff3149b84905";

// The 13 existing watch pages also added to the political programme on YouTube.
const POLITICAL_SPECIALS = [
  "0073c38c-5864-4767-a1d5-7aba0978f71f",
  "2d96f1f4-82e8-4149-83c7-a5a641276f24",
  "07467687-0964-451f-981b-94f782b58f9c",
  "969301e1-643d-4272-8eb9-34660604d8fe",
  "c2346903-78af-43c8-8cba-af0fe215031d",
  "4a433a27-5fef-439b-8a27-c308b5fd3763",
  "aaf7ffa8-c7ee-4c50-bbbe-a08e776f935f",
  "e5ec7bca-ddbb-4b2c-9cb3-65ef4afb4669",
  "b133389c-c000-42ba-b670-f01ca21f1ad4",
  "9c2a5639-b0c8-4880-a78d-bc7f79eecf5e",
  "5f614fab-2adc-4f0e-9515-ed639e12ca08",
  "d8a266b4-958d-4501-a703-ea6b57d93578",
  "151a796b-8cfa-45b5-969b-4de70bb64ac4",
];

export const FEATURED_PROGRAMMES = [
  "سياسة في العمق",
  "منبر الأحد",
  "حصاد الأسبوع",
  "على الطاولة",
  "الشريعة والسياسة",
  "المسافة صفر",
  "صوت المواطن",
  RAMADAN_ARCHIVE.name,
];

const DISPLAY_NAMES: Record<string, string> = {
  "الشريعة و السياسة": "الشريعة والسياسة",
  "حدث و خبر مع رمزي": "حدث وخبر مع رمزي",
  "التنمية و الاقتصاد في أسبوع": "التنمية والاقتصاد في أسبوع",
  "سكاتش كوميدي مع ابو مالك": "سكاتش كوميدي مع أبو مالك",
  "سكاتشات كوميدية مع السيد الاسعد الماجري": "سكاتشات كوميدية مع الأسعد الماجري",
};

export function archivePlaylistName(playlist: ArchivePlaylist) {
  return DISPLAY_NAMES[playlist.name] ?? playlist.name;
}

export function archiveNavigation(playlists: ArchivePlaylist[], activeId: string | null) {
  const visible = playlists.filter(p => p.id !== MARZOUKI_LEGACY_ID && !RAMADAN_SERIES.includes(p.name));
  const active = playlists.find(p => p.id === activeId);
  if (active && !visible.includes(active)) visible.push(active);
  if (playlists.some(p => RAMADAN_SERIES.includes(p.name))) visible.push(RAMADAN_ARCHIVE);
  return visible.map(p => ({ id: p.id, name: archivePlaylistName(p) }));
}

export function resolveArchivePlaylist(id: string | null, playlists: ArchivePlaylist[]) {
  const resolved = id === MARZOUKI_LEGACY_ID ? MARZOUKI_PLAYLIST_ID : id;
  return resolved === RAMADAN_ARCHIVE.id || playlists.some(p => p.id === resolved) ? resolved : null;
}

export function archivePlaylistFilters(id: string, playlists: ArchivePlaylist[]) {
  if (id === RAMADAN_ARCHIVE.id) {
    return playlists.filter(p => RAMADAN_SERIES.includes(p.name)).map(p => `playlist_id.eq.${p.id}`);
  }
  const filters = [`playlist_id.eq.${id}`];
  if (id === POLITICS_PLAYLIST_ID) filters.push(`id.in.(${POLITICAL_SPECIALS.join(",")})`);
  if (id === MARZOUKI_PLAYLIST_ID) filters.push(`playlist_id.eq.${MARZOUKI_LEGACY_ID}`);
  return filters;
}

export function sortRamadanArchive<T extends { published_at: string | null; playlist_id: string | null }>(
  videos: T[],
  playlists: ArchivePlaylist[],
) {
  const series = new Map(playlists.map(p => [p.id, RAMADAN_SERIES.indexOf(p.name)]));
  const rank = (id: string | null) => id ? series.get(id) ?? RAMADAN_SERIES.length : RAMADAN_SERIES.length;
  return videos.toSorted((a, b) =>
    (b.published_at?.slice(0, 4) ?? "").localeCompare(a.published_at?.slice(0, 4) ?? "") ||
    rank(a.playlist_id) - rank(b.playlist_id),
  );
}
