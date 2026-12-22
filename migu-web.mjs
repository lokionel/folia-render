// 咪咕音乐网页音源模块（Folia 外部网页音源接口 v1）
// 后端走站点自己的 /api/migu 转发（worker/migu.ts）。
export const foliaWebSource = 1;
export const manifest = {
    id: 'migu-source',
    name: '咪咕音乐音源',
    version: '0.1.0',
    sources: [{ id: 'migu', name: { 'zh-CN': '咪咕音乐', 'zh-TW': '咪咕音樂', en: 'Migu Music' } }],
};
export const locales = {
    'zh-CN': { name: '咪咕音乐', short: '咪咕' },
    'zh-TW': { name: '咪咕音樂', short: '咪咕' },
    en: { name: 'Migu Music', short: 'Migu' },
};

const text = (v) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');
const list = (v) => (Array.isArray(v) ? v : []);
const rec = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

function normalizeSong(raw) {
    const item = rec(raw);
    const id = text(item.contentId || item.id);
    const singers = list(item.singers || item.singerList);
    const albums = list(item.albums || item.albumList);
    const album = rec(albums[0]);
    const imgItems = list(item.imgItems);
    const cover = text(rec(imgItems[0]).img || item.cover || album.img || '');
    return {
        id,
        title: text(item.name || item.songName),
        artists: singers.map((s) => ({ id: text(rec(s).id || rec(s).name), name: text(rec(s).name) })).filter((a) => a.name),
        album: {
            id: text(album.id || ''),
            name: text(album.name || ''),
            coverUrl: cover,
            ...(album.id ? {} : { ref: false }),
        },
        coverUrl: cover,
        durationMs: Math.max(0, Number(item.duration || 0)) * (Number(item.duration || 0) > 10000 ? 1 : 1000),
        data: {
            contentId: id,
            copyrightId: text(item.copyrightId || ''),
            songId: text(item.songId || item.id || ''),
        },
    };
}

export function createSource(env) {
    const apiBase = (env.web && env.web.apiBase) || '/api/migu';
    const get = async (path) => {
        const res = await fetch(`${apiBase}${path}`);
        if (!res.ok) throw env.error('network', `咪咕接口请求失败 (${res.status})`);
        return res.json();
    };
    return {
        id: 'migu',
        displayName: env.text('name'),
        shortName: env.text('short'),
        capabilities: {
            'search@1': {
                async searchSongs(query, limit, offset) {
                    const pageNo = Math.floor(offset / limit) + 1;
                    const data = await get(`/search?text=${encodeURIComponent(query)}&pageNo=${pageNo}&pageSize=${limit}`);
                    const result = list(rec(data.songResultData).result);
                    const items = result.map(normalizeSong).filter((s) => s.id && s.title);
                    const total = Number(rec(data.songResultData).totalCount || items.length) || items.length;
                    return { items, total, hasMore: offset + items.length < total, nextOffset: offset + items.length };
                },
            },
            'playback.audio@1': {
                audioQualityLevels: ['standard', 'high'],
                async getAudioSource(song, quality) {
                    const data = rec(song.data);
                    const toneFlag = quality === 'high' ? 'HQ' : 'PQ';
                    const params = new URLSearchParams({
                        contentId: text(data.contentId || song.id),
                        copyrightId: text(data.copyrightId || ''),
                        toneFlag,
                    });
                    let resp = await get(`/url?${params}`);
                    let url = text(rec(resp.data).url);
                    if (!url && toneFlag !== 'PQ') {
                        params.set('toneFlag', 'PQ');
                        resp = await get(`/url?${params}`);
                        url = text(rec(resp.data).url);
                    }
                    if (!url) return null;
                    return { url: url.replace(/^http:/, 'https:') };
                },
            },
            'lyrics@1': {
                async getLyrics(song) {
                    const data = rec(song.data);
                    const copyrightId = text(data.copyrightId || '');
                    if (!copyrightId) return null;
                    const resp = await get(`/lyric?copyrightId=${encodeURIComponent(copyrightId)}`);
                    const lyric = text(resp.lyric);
                    if (!lyric) return null;
                    return { main: { format: 'lrc', text: lyric }, isPureMusic: env.isPureMusicText(lyric) };
                },
            },
        },
    };
}
