import { getStore } from '@netlify/blobs';

const STORE_NAME = 'pm-rskt-shared';
const DB_KEY = 'shared-db';

const DEFAULT_DB = {
  draft: null,
  history: [],
  customTemplate: null,
  masterData: [],
  reviewQueue: [],
  botSettings: {
    telegramBotToken: '',
    geminiApiKey: '',
    webhookUrl: '',
    webhookActive: false,
    updatedAt: null,
  },
  updatedAt: null,
};

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

async function readDb(store) {
  try {
    const data = await store.get(DB_KEY, { type: 'json' });
    if (!data || typeof data !== 'object') {
      return { ...DEFAULT_DB };
    }
    return {
      draft: data.draft ?? null,
      history: Array.isArray(data.history) ? data.history : [],
      customTemplate: Array.isArray(data.customTemplate)
        ? data.customTemplate
        : null,
      masterData: Array.isArray(data.masterData) ? data.masterData : [],
      reviewQueue: Array.isArray(data.reviewQueue) ? data.reviewQueue : [],
      botSettings:
        data.botSettings && typeof data.botSettings === 'object'
          ? {
              telegramBotToken: data.botSettings.telegramBotToken || '',
              geminiApiKey: data.botSettings.geminiApiKey || '',
              webhookUrl: data.botSettings.webhookUrl || '',
              webhookActive: Boolean(data.botSettings.webhookActive),
              updatedAt: data.botSettings.updatedAt ?? null,
            }
          : { ...DEFAULT_DB.botSettings },
      updatedAt: data.updatedAt ?? null,
    };
  } catch {
    return { ...DEFAULT_DB };
  }
}

export default async (req) => {
  const url = new URL(req.url);
  const urlPath = url.pathname;
  const method = req.method.toUpperCase();

  try {
    const store = getStore(STORE_NAME);

    if (method === 'GET' && urlPath === '/api/shared') {
      const db = await readDb(store);
      return jsonResponse(db, 200);
    }

    if (method === 'POST' && urlPath === '/api/draft') {
      const body = await req.json().catch(() => ({}));
      const db = await readDb(store);
      db.draft = body?.draft ?? null;
      db.updatedAt = new Date().toISOString();
      await store.setJSON(DB_KEY, db);
      return jsonResponse({ ok: true, updatedAt: db.updatedAt }, 200);
    }

    if (method === 'POST' && urlPath === '/api/history') {
      const body = await req.json().catch(() => ({}));
      const report = body?.report;
      if (!report || typeof report !== 'object') {
        return jsonResponse({ error: 'Invalid report payload' }, 400);
      }
      const db = await readDb(store);
      const snapshot = {
        ...report,
        id: report.id || `report-${Date.now()}`,
        updatedAt: new Date().toISOString(),
      };
      db.history = [
        snapshot,
        ...db.history.filter((item) => item.id !== snapshot.id),
      ].slice(0, 50);
      db.updatedAt = snapshot.updatedAt;
      await store.setJSON(DB_KEY, db);
      return jsonResponse(
        { history: db.history, updatedAt: db.updatedAt },
        200
      );
    }

    if (method === 'DELETE' && urlPath.startsWith('/api/history/')) {
      const id = decodeURIComponent(urlPath.replace('/api/history/', ''));
      const db = await readDb(store);
      db.history = db.history.filter((item) => item.id !== id);
      db.updatedAt = new Date().toISOString();
      await store.setJSON(DB_KEY, db);
      return jsonResponse(
        { history: db.history, updatedAt: db.updatedAt },
        200
      );
    }

    if (method === 'POST' && urlPath === '/api/template') {
      const body = await req.json().catch(() => ({}));
      const db = await readDb(store);
      db.customTemplate = Array.isArray(body?.sections) ? body.sections : null;
      db.updatedAt = new Date().toISOString();
      await store.setJSON(DB_KEY, db);
      return jsonResponse({ ok: true, updatedAt: db.updatedAt }, 200);
    }

    if (method === 'POST' && urlPath === '/api/master-data') {
      const body = await req.json().catch(() => ({}));
      const db = await readDb(store);
      db.masterData = Array.isArray(body?.masterData) ? body.masterData : [];
      db.updatedAt = new Date().toISOString();
      await store.setJSON(DB_KEY, db);
      return jsonResponse(
        { ok: true, masterData: db.masterData, updatedAt: db.updatedAt },
        200
      );
    }

    if (method === 'POST' && urlPath === '/api/bot-settings') {
      const body = await req.json().catch(() => ({}));
      const db = await readDb(store);
      const token = String(body?.telegramBotToken ?? db.botSettings?.telegramBotToken ?? '').trim();
      const geminiKey = String(body?.geminiApiKey ?? db.botSettings?.geminiApiKey ?? '').trim();
      const webhookUrl = `${url.origin}/api/telegram-webhook`;
      let webhookActive = Boolean(db.botSettings?.webhookActive);
      let webhookError = null;

      if (body?.activateWebhook && token) {
        try {
          const tgRes = await fetch(
            `https://api.telegram.org/bot${token}/setWebhook`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ url: webhookUrl }),
            }
          );
          const tgJson = await tgRes.json().catch(() => ({}));
          if (tgJson.ok) {
            webhookActive = true;
          } else {
            webhookActive = false;
            webhookError = tgJson.description || 'Gagal mengaktifkan webhook Telegram';
          }
        } catch (err) {
          webhookActive = false;
          webhookError = err instanceof Error ? err.message : 'Network error';
        }
      }

      db.botSettings = {
        telegramBotToken: token,
        geminiApiKey: geminiKey,
        webhookUrl,
        webhookActive,
        updatedAt: new Date().toISOString(),
      };
      db.updatedAt = db.botSettings.updatedAt;
      await store.setJSON(DB_KEY, db);
      return jsonResponse(
        {
          ok: !webhookError,
          botSettings: db.botSettings,
          webhookError,
        },
        webhookError ? 400 : 200
      );
    }

    if (method === 'DELETE' && urlPath.startsWith('/api/review-queue/')) {
      const id = decodeURIComponent(urlPath.replace('/api/review-queue/', ''));
      const db = await readDb(store);
      db.reviewQueue = db.reviewQueue.filter((item) => item.id !== id);
      db.updatedAt = new Date().toISOString();
      await store.setJSON(DB_KEY, db);
      return jsonResponse(
        { ok: true, reviewQueue: db.reviewQueue, updatedAt: db.updatedAt },
        200
      );
    }

    if (method === 'POST' && urlPath === '/api/telegram-webhook') {
      const update = await req.json().catch(() => ({}));
      const message = update?.message || update?.channel_post;
      const chatId = message?.chat?.id;
      const photos = Array.isArray(message?.photo) ? message.photo : [];

      if (!chatId) {
        return jsonResponse({ ok: true, ignored: true }, 200);
      }

      const db = await readDb(store);
      const token =
        db.botSettings?.telegramBotToken ||
        process.env.TELEGRAM_BOT_TOKEN ||
        '';
      const geminiKey =
        db.botSettings?.geminiApiKey || process.env.GEMINI_API_KEY || '';

      const replyTelegram = async (text) => {
        if (!token) return;
        await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat_id: chatId, text }),
        }).catch(() => {});
      };

      if (!token) {
        return jsonResponse({ ok: false, error: 'Missing Telegram token' }, 200);
      }

      if (photos.length === 0) {
        const masterCount = (db.masterData || []).filter(
          (m) => Array.isArray(m.photos) && m.photos.length > 0
        ).length;
        await replyTelegram(
          `🤖 Bot Preventive Maintenance RSKT aktif!\n` +
            `• Master Data referensi: ${masterCount} item\n\n` +
            `Silakan kirim FOTO perangkat/layar ke chat ini (sebagai Foto, bukan File). AI Vision akan mencocokkannya otomatis ke checklist.`
        );
        return jsonResponse({ ok: true, repliedText: true }, 200);
      }

      // Download full photo for storage and balanced-res photo (640-1024px) so AI Vision can read clinic signs clearly
      const largestPhoto = photos[photos.length - 1];
      const aiPhoto =
        photos.find((p) => (p.width ?? 0) >= 640 && (p.width ?? 0) <= 1024) ||
        largestPhoto;

      const downloadTgBase64 = async (fileId) => {
        const metaRes = await fetch(
          `https://api.telegram.org/bot${token}/getFile?file_id=${encodeURIComponent(
            fileId
          )}`
        );
        const meta = await metaRes.json().catch(() => ({}));
        const fp = meta?.result?.file_path;
        if (!fp) return null;
        const imgRes = await fetch(
          `https://api.telegram.org/file/bot${token}/${fp}`
        );
        const buf = Buffer.from(await imgRes.arrayBuffer());
        return buf.toString('base64');
      };

      const [imgBase64, aiImgBase64] = await Promise.all([
        downloadTgBase64(largestPhoto.file_id),
        aiPhoto.file_id === largestPhoto.file_id
          ? Promise.resolve(null)
          : downloadTgBase64(aiPhoto.file_id),
      ]);

      if (!imgBase64) {
        await replyTelegram('Gagal mengambil file foto dari Telegram.');
        return jsonResponse({ ok: true }, 200);
      }

      const visionBase64 = aiImgBase64 || imgBase64;
      const dataUrl = `data:image/jpeg;base64,${imgBase64}`;
      const caption = String(message?.caption ?? '').trim();
      const senderName = [
        message?.from?.first_name,
        message?.from?.last_name,
      ]
        .filter(Boolean)
        .join(' ') || message?.from?.username || 'Telegram';

      const now = new Date();
      const pad = (n) => String(n).padStart(2, '0');
      const timeNow = `${pad((now.getUTCHours() + 7) % 24)}:${pad(
        now.getUTCMinutes()
      )}`;

      const masterWithPhotos = (db.masterData || []).filter(
        (m) => Array.isArray(m.photos) && m.photos.length > 0
      );

      let matchedTarget = null;
      let matchReason = 'Tidak ada foto referensi yang cocok di Master Data.';

      if (geminiKey && masterWithPhotos.length > 0) {
        const parts = [
          {
            text:
              'Kamu adalah sistem AI Vision Preventive Maintenance RSUD Kabupaten Tangerang. ' +
              'Tugasmu: bandingkan FOTO BARU dari Telegram (gambar pertama) dengan daftar FOTO REFERENSI Master Data berikut.\n' +
              'ATURAN PENTING:\n' +
              '1. Baca dulu teks papan nama klinik/poli/ruangan/konter/judul aplikasi pada foto baru (misalnya "KLINIK BDH ONKOLOGI", "KLINIK THT", "Instalasi Radiologi", "Depo Farmasi", "Loket Pendaftaran", "LIS", "The Dude").\n' +
              '2. JANGAN PERNAH mencocokkan ke item lain jika teks papan nama atau identitas ruangannya berbeda (contoh: foto bertuliskan "ONKOLOGI" TIDAK BOLEH masuk ke "THT"; foto "Instalasi Radiologi" atau "Farmasi" TIDAK BOLEH masuk ke "Loket Pendaftaran" walaupun sama-sama meja loket/konter).\n' +
              '3. Jika layar monitor/TV pada foto terlihat MATI/HITAM (OFF), atau mesin APM/KIOSK sedang mati maupun dibungkus terpal/plastik biru, TETAP COCOKKAN ke item Master Data tersebut dengan melihat lokasi ruangan, dinding, lantai, meja, atau posisi perangkatnya.\n' +
              '4. Jika ragu-ragu atau hanya mirip bentuk ruangan/konternya saja tanpa kecocokan identitas lokasi yang pasti, WAJIB anggap TIDAK COCOK (matched: false) agar masuk Review manual.\n' +
              '5. Jika cocok dengan salah satu item Master Data (confidence >= 0.80), kembalikan JSON: ' +
              '{"matched": true, "targetValue": "<targetValue>", "confidence": 0.95, "reason": "<alasan singkat max 10 kata>"}.\n' +
              '6. Jika tidak ada yang cocok di Master Data (atau nama poli/ruangan pada foto tidak ada di daftar), kembalikan: ' +
              '{"matched": false, "targetValue": null, "confidence": 0.2, "reason": "<alasan singkat max 12 kata>"}.\n' +
              (caption ? `Caption dari pengirim Telegram: "${caption}"\n` : ''),
          },
          {
            inlineData: {
              mimeType: 'image/jpeg',
              data: visionBase64,
            },
          },
        ];

        const maxPhotosPerEntry = masterWithPhotos.length > 25 ? 1 : 2;
        for (const entry of masterWithPhotos.slice(0, 60)) {
          parts.push({
            text: `Referensi Item -> targetValue: "${entry.targetValue}", nama: "${entry.label}", lokasi: "${entry.breadcrumb}"${
              entry.keywords ? `, ciri: "${entry.keywords}"` : ''
            }`,
          });
          for (const refPhoto of entry.photos.slice(0, maxPhotosPerEntry)) {
            const raw = String(refPhoto.dataUrl || '');
            const commaIdx = raw.indexOf(',');
            if (commaIdx > -1) {
              const b64 = raw.slice(commaIdx + 1);
              const mimeMatch = raw.match(/^data:([^;]+);/);
              parts.push({
                inlineData: {
                  mimeType: mimeMatch ? mimeMatch[1] : 'image/jpeg',
                  data: b64,
                },
              });
            }
          }
        }

        const callGeminiWithRetry = async () => {
          const models = [
            'gemini-3.5-flash-lite',
            'gemini-3.5-flash',
          ];
          let lastError = 'Gagal memanggil Gemini Vision';
          for (const model of models) {
            for (let attempt = 0; attempt < 2; attempt++) {
              const res = await fetch(
                `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
                  geminiKey
                )}`,
                {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    contents: [{ role: 'user', parts }],
                    generationConfig: {
                      responseMimeType: 'application/json',
                      temperature: 0.1,
                      maxOutputTokens: 320,
                      mediaResolution: 'MEDIA_RESOLUTION_MEDIUM',
                    },
                  }),
                }
              );
              const json = await res.json().catch(() => ({}));
              if (res.ok && !json?.error) {
                return { ok: true, json };
              }
              lastError = `Gemini API Error (${res.status}): ${
                json?.error?.message || 'Gagal memanggil Gemini Vision'
              }`;
              if (res.status === 503 || res.status === 429) {
                await new Promise((r) => setTimeout(r, 900));
                continue;
              }
              break;
            }
          }
          return { ok: false, error: lastError };
        };

        try {
          const gemOutcome = await callGeminiWithRetry();
          if (!gemOutcome.ok) {
            matchReason = gemOutcome.error;
          } else {
            const rawText =
              gemOutcome.json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
            const jsonMatch = rawText.match(/\{[\s\S]*\}/);
            let parsed = null;
            try {
              parsed = JSON.parse(jsonMatch ? jsonMatch[0] : rawText);
            } catch {
              const mMatch = /"matched"\s*:\s*(true|false)/i.exec(rawText);
              const tMatch = /"targetValue"\s*:\s*"([^"]+)"/.exec(rawText);
              const cMatch = /"confidence"\s*:\s*([0-9.]+)/.exec(rawText);
              const rMatch = /"reason"\s*:\s*"([^"]*)/.exec(rawText);
              if (mMatch) {
                parsed = {
                  matched: mMatch[1].toLowerCase() === 'true',
                  targetValue: tMatch ? tMatch[1] : null,
                  confidence: cMatch ? Number(cMatch[1]) : 0.85,
                  reason: rMatch ? rMatch[1] : '',
                };
              }
            }
            if (
              parsed?.matched &&
              parsed?.targetValue &&
              Number(parsed?.confidence ?? 0) >= 0.8
            ) {
              matchedTarget = masterWithPhotos.find(
                (m) => m.targetValue === parsed.targetValue
              );
              matchReason = parsed.reason || 'Cocok dengan foto Master Data.';
            } else if (parsed?.reason) {
              matchReason = parsed.reason;
            }
          }
        } catch (err) {
          matchReason = `Gagal memproses AI Vision (${
            err instanceof Error ? err.message : 'parse error'
          }); masuk antrean Review.`;
        }
      } else if (!geminiKey) {
        matchReason = 'Gemini API Key belum diatur; masuk antrean Review.';
      } else {
        matchReason = 'Master Data belum memiliki foto referensi; masuk antrean Review.';
      }

      const newPhoto = {
        id: `tg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        dataUrl,
        caption: caption || `Via Telegram (${senderName})`,
        timestamp: timeNow,
      };

      // Re-read latest DB right before writing to minimize race conditions when Telegram sends multiple photos concurrently
      await new Promise((r) =>
        setTimeout(r, Math.floor(Math.random() * 250))
      );
      const latestDb = await readDb(store);

      let insertedToDraft = false;
      if (
        matchedTarget &&
        latestDb.draft &&
        Array.isArray(latestDb.draft.sections)
      ) {
        const parts = matchedTarget.targetValue.split(':');
        const kind = parts[0];
        const secId = parts[1];
        for (const sec of latestDb.draft.sections) {
          if (sec.id !== secId) continue;
          if (kind === 'section') {
            sec.photos = [...(sec.photos || []), newPhoto];
            insertedToDraft = true;
          } else if (kind === 'subgroup') {
            const sgId = parts[2];
            const sg = (sec.subGroups || []).find((g) => g.id === sgId);
            if (sg) {
              sg.photos = [...(sg.photos || []), newPhoto];
              insertedToDraft = true;
            }
          } else if (kind === 'item') {
            const itemId = parts[2];
            const sgId = parts[3];
            if (sgId) {
              const sg = (sec.subGroups || []).find((g) => g.id === sgId);
              const it = sg?.items?.find((i) => i.id === itemId);
              if (it) {
                it.photos = [...(it.photos || []), newPhoto];
                insertedToDraft = true;
              }
            } else {
              const it = (sec.items || []).find((i) => i.id === itemId);
              if (it) {
                it.photos = [...(it.photos || []), newPhoto];
                insertedToDraft = true;
              }
            }
          }
        }

        // Fallback: if IDs changed after reordering/copying, match by item label or section title
        if (!insertedToDraft) {
          const cleanLabel = String(matchedTarget.label || '')
            .replace(/^[A-Za-z0-9]+\.\s*/, '')
            .replace(/^[a-z]\)\.\s*/i, '')
            .trim()
            .toLowerCase();
          if (cleanLabel) {
            for (const sec of latestDb.draft.sections) {
              if (insertedToDraft) break;
              if (
                sec.isStandalone &&
                sec.title.trim().toLowerCase() === cleanLabel &&
                sec.items?.[0]
              ) {
                sec.items[0].photos = [...(sec.items[0].photos || []), newPhoto];
                insertedToDraft = true;
                break;
              }
              for (const it of sec.items || []) {
                if (it.label.trim().toLowerCase() === cleanLabel) {
                  it.photos = [...(it.photos || []), newPhoto];
                  insertedToDraft = true;
                  break;
                }
              }
              if (insertedToDraft) break;
              for (const sg of sec.subGroups || []) {
                for (const it of sg.items || []) {
                  if (it.label.trim().toLowerCase() === cleanLabel) {
                    it.photos = [...(it.photos || []), newPhoto];
                    insertedToDraft = true;
                    break;
                  }
                }
                if (insertedToDraft) break;
              }
            }
          }
        }
      }

      if (insertedToDraft) {
        latestDb.updatedAt = new Date().toISOString();
        await store.setJSON(DB_KEY, latestDb);
        await replyTelegram(
          `✅ Foto masuk otomatis ke checklist:\n• ${matchedTarget.label}`
        );
      } else {
        latestDb.reviewQueue = [
          {
            id: newPhoto.id,
            dataUrl,
            caption: newPhoto.caption,
            timestamp: timeNow,
            telegramUser: senderName,
            reason: matchReason,
            status: 'review',
            createdAt: new Date().toISOString(),
          },
          ...(latestDb.reviewQueue || []),
        ].slice(0, 50);
        latestDb.updatedAt = new Date().toISOString();
        await store.setJSON(DB_KEY, latestDb);
        await replyTelegram(
          `⚠️ Foto tidak cocok dengan Master Data.\nStatus: PERLU REVIEW (silakan masukkan manual di menu Master Data → Antrean Review).\nAlasan: ${matchReason}`
        );
      }

      return jsonResponse({ ok: true, matched: Boolean(insertedToDraft) }, 200);
    }

    // For /api/ocr-timestamp on Netlify, let client-side tesseract.js fallback handle OCR cleanly
    return jsonResponse({ error: 'Not found' }, 404);
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Server error' },
      500
    );
  }
};

export const config = {
  path: '/api/*',
};
