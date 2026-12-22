// worker/migu.ts
// 咪咕音乐非官方接口转发：搜索、播放链接、歌词。浏览器直连咪咕会被 Referer/CORS 拦，
// 所以经站点自己的 Worker 转发。接口形状参考开源项目 music-lib 的咪咕实现。

const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 9_1 like Mac OS X) AppleWebKit/601.1.46 (KHTML, like Gecko) Version/9.0 Mobile/13B143 Safari/601.1";
const ANDROID_UA = "Mozilla/5.0 (Linux; U; Android 11.0.0; zh-cn; MI 9 Build/OPR1.170623.032) AppleWebKit/534.30 (KHTML, like Gecko) Version/4.0 Mobile Safari/534.30";

async function miguGet(url, headers= {}) {
    const res = await fetch(url, {
        headers: { "User-Agent": UA, Referer: "http://music.migu.cn/", ...headers },
    });
    const text = await res.text();
    try {
        return JSON.parse(text);
    } catch {
        return { code: "parse-error", raw: text.slice(0, 500) };
    }
}

const json = (data, status = 200) =>
    new Response(JSON.stringify(data), {
        status,
        headers: { "content-type": "application/json; charset=utf-8" },
    });

export async function handleMigu(request) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/^\/api\/migu/, "");

    if (path === "/search") {
        const text = url.searchParams.get("text") || "";
        const pageNo = url.searchParams.get("pageNo") || "1";
        const pageSize = url.searchParams.get("pageSize") || "20";
        const params = new URLSearchParams({
            ua: "Android_migu",
            version: "5.0.1",
            text,
            pageNo,
            pageSize,
            searchSwitch: JSON.stringify({ song: 1, album: 0, singer: 0, tagSong: 0, mvSong: 0, songlist: 0, bestShow: 1 }),
        });
        const data = await miguGet(`https://pd.musicapp.migu.cn/MIGUM2.0/v1.0/content/search_all.do?${params}`);
        return json(data);
    }

    if (path === "/url") {
        const contentId = url.searchParams.get("contentId") || "";
        const copyrightId = url.searchParams.get("copyrightId") || "";
        const toneFlag = url.searchParams.get("toneFlag") || "PQ";
        const params = new URLSearchParams({
            netType: "01",
            resourceType: "2",
            contentId,
            toneFlag,
        });
        if (copyrightId) params.set("copyrightId", copyrightId);
        const data = await miguGet(`https://c.musicapp.migu.cn/MIGUM2.0/v2.1/content/listen-url?${params}`, {
            "User-Agent": ANDROID_UA,
            channel: "0146951",
            version: "5.0.1",
            Referer: "https://music.migu.cn/",
        });
        return json(data);
    }

    if (path === "/lyric") {
        const copyrightId = url.searchParams.get("copyrightId") || "";
        const params = new URLSearchParams({
            needSimple: "00",
            resourceType: "2",
            resourceId: copyrightId,
        });
        const data = (await miguGet(
            `https://c.musicapp.migu.cn/MIGUM2.0/v1.0/content/resourceinfo.do?${params}`,
        ));
        const lyricUrl = data?.resource?.[0]?.lyricUrl || data?.resource?.[0]?.lrcUrl || "";
        if (!lyricUrl) return json({ lyric: "" });
        const res = await fetch(lyricUrl.replace(/^http:/, "https:"), {
            headers: { "User-Agent": UA, Referer: "https://y.migu.cn/" },
        });
        return json({ lyric: await res.text() });
    }

    return json({ code: "not-found" }, 404);
}
