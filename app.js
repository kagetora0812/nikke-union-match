/*
  NIKKE UNION MATCH
  app.js
*/


// ========================================
// Supabase
// ========================================

const SUPABASE_URL =
  "https://igoekrvpgnjberppiawf.supabase.co";

const SUPABASE_ANON_KEY =
  "sb_publishable_xSjnNTnh667o9IesU5g5Kw_xcdg9bbh";

const hasSupabaseConfig =
  !SUPABASE_URL.includes("YOUR_") &&
  !SUPABASE_ANON_KEY.includes("YOUR_");

const sb =
  hasSupabaseConfig &&
  window.supabase
    ? window.supabase.createClient(
        SUPABASE_URL,
        SUPABASE_ANON_KEY
      )
    : null;


// ========================================
// アクセス解析
// 管理画面でPV / ユニーク数を確認するため、
// 公開サイトを開いた時に1回だけ記録します。
// ========================================

const ACCESS_VISITOR_KEY =
  "nikke_union_match_visitor_v1";


function getOrCreateAccessVisitorId() {

  try {

    let visitorId =
      localStorage.getItem(
        ACCESS_VISITOR_KEY
      );

    if (visitorId) {
      return visitorId;
    }

    if (
      window.crypto
      &&
      typeof window.crypto.randomUUID === "function"
    ) {
      visitorId =
        window.crypto.randomUUID();
    } else {
      visitorId =
        `v-${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
    }

    localStorage.setItem(
      ACCESS_VISITOR_KEY,
      visitorId
    );

    return visitorId;

  } catch {

    // localStorageが使えない場合でもサイト本体は止めない
    return `temp-${Date.now()}-${Math.random().toString(36).slice(2)}`;

  }

}


async function recordSiteAccess() {

  if (!sb) {
    return;
  }

  try {

    const visitorId =
      getOrCreateAccessVisitorId();

    const { error } =
      await sb.rpc(
        "record_site_visit",
        {
          p_visitor_id:
            visitorId
        }
      );

    if (error) {
      console.debug(
        "アクセス記録をスキップしました。",
        error.message || error
      );
    }

  } catch (error) {

    // 解析失敗で本体機能を止めない
    console.debug(
      "アクセス記録エラー",
      error
    );

  }

}


// ========================================
// 共通
// ========================================

const $ = selector =>
  document.querySelector(selector);


// ========================================
// Xシェア用
// 直前に登録した募集情報
// ========================================

let lastRegisteredRecruitment = null;

// ========================================
// X収集カード 公開表示
// BOTが x_recruitment_candidates に保存した候補を
// public_x_recruitment_list RPC 経由で安全に取得する。
// DB側・画面側の両方で48時間以内だけを表示する。
// ========================================
const X_LISTED_PUBLIC_RPC = "public_x_recruitment_list_v4";
const X_LISTED_MAX_ITEMS = 100;
const X_LISTED_HOURS = 48;

// 登録前プレビューの確定フラグ
let registrationPreviewApproved = false;
let registrationPreviewObjectUrl = null;
let registrationPreviewPreparedFile = null;

// PASS再編集・再延長
let loadedManagedRecruitment = null;
let loadedManagePass = "";
let loadedManagePassHash = "";
let webPushManageMode = false;
let manageMembershipRenewalConfirmed = false;
let manageEditPreparedFile = null;
let manageEditObjectUrl = null;

// Web Push端末認証（PASS自体を保存・復元しない）
const WEB_PUSH_MANAGE_TOKEN_KEY = "um_webpush_union_token_v1";
const WEB_PUSH_MANAGE_API = "https://igoekrvpgnjberppiawf.supabase.co/functions/v1/web-push-union-control";
async function callWebPushManage(action, extra = {}) {
  const token = localStorage.getItem(WEB_PUSH_MANAGE_TOKEN_KEY);
  if (!token) throw new Error("端末認証がありません。PASSで管理してください。");
  if ('Notification' in window && Notification.permission !== 'granted')
    throw new Error("通知許可が解除されています。PASSで管理してください。");
  const scopeUrl = new URL("../", document.querySelector('script[src*="notification-ui.js"]')?.src || document.baseURI).href;
  let reg = await navigator.serviceWorker?.getRegistration(scopeUrl);
  if (!reg && navigator.serviceWorker) {
    reg = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise((_, reject) => setTimeout(() => reject(new Error("通知の初期化が完了していません")), 5000))
    ]);
  }
  const sub = await reg?.pushManager?.getSubscription();
  if (!sub) throw new Error("通知登録がありません。PASSで管理してください。");
  const response = await fetch(WEB_PUSH_MANAGE_API, {
    method: "POST", mode: "cors", cache: "no-store",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify({action, session_token: token, subscription: sub.toJSON(), ...extra})
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "端末認証エラー");
  return result;
}
// Browser-stored credentials must not outlive an explicitly revoked or lost
// local PushSubscription. Transient network/server failures are NOT revocations.
function isWebPushDeviceDefinitelyInvalid(error) {
  const msg=String(error?.message||'');
  return msg.includes('通知登録がありません')
    || msg.includes('通知許可が解除されています')
    || ['DEVICE_NOT_VERIFIED','SUBSCRIPTION_NOT_OWNED','MEMBERSHIP_EXPIRED','TOKEN_REQUIRED'].some(code=>msg.includes(code));
}
let webPushManageOpening = false;
function showWebPushManageStatus(message, isError = false) {
  const node = document.getElementById("umWebPushManageStatus");
  if (!node) return;
  node.textContent = message;
  node.hidden = !message;
  node.classList.toggle("um-manage-error", isError);
}
async function openWebPushManageIfAuthorized() {
  if (discordManageV1Mode || webPushManageOpening) return;
  if (!localStorage.getItem(WEB_PUSH_MANAGE_TOKEN_KEY)) return;
  webPushManageOpening = true;
  showWebPushManageStatus("端末認証を確認しています…");
  try {
    const result = await callWebPushManage("manage_get");
    if (!document.getElementById("managePage")?.classList.contains("active")) return;
    if (!result?.authorized || result?.managed?.type !== "union") {
      throw new Error("この端末ではユニオンの管理認証を確認できませんでした。");
    }
    clearLoadedManageRecruitment();
    loadedManagedRecruitment = result.managed;
    webPushManageMode = true;
    loadedManagePass = "";
    loadedManagePassHash = "";
    resetManageImageState();
    resetManageActionMenu();
    // 管理情報を表示できても期限延長の成功とはみなさない。
    showWebPushManageStatus("利用確認と14日延長を処理しています…");
    try {
      const renewed = await callWebPushManage("renew");
      if (!renewed?.renewed || !renewed?.expires_at) {
        throw new Error("期限延長の成功結果が返されませんでした。");
      }
      loadedManagedRecruitment = {
        ...loadedManagedRecruitment,
        member_expires_at: renewed.expires_at,
        expires_at: renewed.expires_at
      };
      manageMembershipRenewalConfirmed = true;
      showWebPushManageStatus("");
    } catch (renewError) {
      manageMembershipRenewalConfirmed = false;
      console.error("端末認証後の期限延長失敗", renewError);
      showWebPushManageStatus("期限を更新できませんでした（" + String(renewError?.message || "通信エラー") + "）。PASSでの利用確認も可能です。", true);
    }
    renderLoadedManageRecruitment();
    document.getElementById("umWebPushManageNotice")?.remove();
    await loadTotalRegisteredUnionCount();
  } catch (error) {
    if (isWebPushDeviceDefinitelyInvalid(error)) {
      // Stale local device token: do not display a permanent error on PASS.
      localStorage.removeItem(WEB_PUSH_MANAGE_TOKEN_KEY);
      webPushManageMode = false;
      showWebPushManageStatus("");
    } else {
      // Automatic device auth is only a convenience. Network/SW startup
      // failures must never leave a red banner on the normal PASS screen.
      console.warn("Web Push端末管理の自動確認をスキップ", error);
      showWebPushManageStatus("");
    }
  } finally {
    webPushManageOpening = false;
  }
}

// Discord BOT経由 再掲載 V2
const DISCORD_REPUBLISH_V2_PARAM = "discord_republish_v2";
let discordRepublishV2Mode = false;
let discordRepublishV2TokenHash = "";
let discordRepublishV2Info = null;

// Discord /unionmatch 経由 編集 V1
const DISCORD_MANAGE_V1_PARAM = "discord_manage_v1";
let discordManageV1Mode = false;
let discordManageV1SessionHash = "";



function escapeHtml(value) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    }[char])
  );
}


// ========================================
// 募集記事URL
// X / BlablaLink / Discord / その他のHTTP(S) URLに対応
// ========================================

function validRecruitmentUrl(value) {

  try {

    const url =
      new URL(
        String(value || "").trim()
      );

    if (
      url.protocol !== "https:"
      &&
      url.protocol !== "http:"
    ) {
      return false;
    }

    const host =
      url.hostname
        .toLowerCase()
        .replace(/^www\./, "");

    if (
      host === "x.com"
      ||
      host === "twitter.com"
    ) {
      return /^\/[^/]+\/status\/\d+\/?$/
        .test(url.pathname);
    }

    return true;

  } catch {

    return false;

  }

}


function getRecruitmentPlatform(value) {

  try {

    const url =
      new URL(value);

    const host =
      url.hostname
        .toLowerCase()
        .replace(/^www\./, "");

    if (
      host === "x.com"
      ||
      host === "twitter.com"
    ) {
      return "X";
    }

    if (
      host === "blablalink.com"
      ||
      host.endsWith(".blablalink.com")
    ) {
      return "BlablaLink";
    }

    if (
      host === "discord.gg"
      ||
      host === "discord.com"
      ||
      host.endsWith(".discord.com")
    ) {
      return "Discord";
    }

    return "その他";

  } catch {

    return "その他";

  }

}


function isXRecruitmentUrl(value) {
  return getRecruitmentPlatform(value) === "X";
}


function getRecruitmentButtonLabel(value) {

  const platform =
    getRecruitmentPlatform(value);

  if (platform === "X") {
    return "Xで募集記事を開く ↗";
  }

  if (platform === "BlablaLink") {
    return "BlablaLinkで募集記事を開く ↗";
  }

  return "募集記事を開く ↗";
}


// ========================================
// BlablaLink 自動キャプチャ
// 対応URL：/post/detail?...&post_uuid=...
// ========================================

function isBlablaLinkPostUrl(value) {
  try {
    const url = new URL(String(value || "").trim());
    const host = url.hostname.toLowerCase().replace(/^www\./, "");

    if (
      host !== "blablalink.com" &&
      !host.endsWith(".blablalink.com")
    ) {
      return false;
    }

    return (
      url.pathname === "/post/detail" &&
      Boolean(url.searchParams.get("post_uuid"))
    );
  } catch {
    return false;
  }
}

async function fetchBlablaLinkPreviewFile(value) {
  if (!isBlablaLinkPostUrl(value)) {
    throw new Error("INVALID_BLABLALINK_POST_URL");
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 35000);

  try {
    const response = await fetch(
      `${SUPABASE_URL}/functions/v1/blablalink-preview`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "apikey": SUPABASE_ANON_KEY,
          "Authorization": `Bearer ${SUPABASE_ANON_KEY}`
        },
        body: JSON.stringify({
          url: String(value || "").trim()
        }),
        signal: controller.signal
      }
    );

    if (!response.ok) {
      let message = `BLABLALINK_PREVIEW_HTTP_${response.status}`;
      try {
        const data = await response.json();
        message = data?.error || data?.message || message;
      } catch {}
      throw new Error(message);
    }

    const contentType = response.headers.get("content-type") || "image/png";
    if (!contentType.startsWith("image/")) {
      throw new Error("BLABLALINK_PREVIEW_NOT_IMAGE");
    }

    const blob = await response.blob();
    if (!blob.size) {
      throw new Error("BLABLALINK_PREVIEW_EMPTY");
    }

    const cleanType = contentType.split(";")[0];
    const extension =
      cleanType.includes("webp")
        ? "webp"
        : cleanType.includes("jpeg")
          ? "jpg"
          : "png";

    return new File(
      [blob],
      `blablalink-preview-${Date.now()}.${extension}`,
      { type: cleanType, lastModified: Date.now() }
    );
  } finally {
    clearTimeout(timer);
  }
}

// ========================================
// 任意募集画像
// 元画像は20MBまで受付 → ブラウザ側で自動最適化
// Supabaseへは原則1.8MB以下の画像をアップロード
// ========================================

const PREVIEW_SOURCE_MAX_BYTES = 20 * 1024 * 1024;
const PREVIEW_UPLOAD_TARGET_BYTES = 1.8 * 1024 * 1024;
const PREVIEW_MAX_WIDTH = 1920;
const PREVIEW_MAX_HEIGHT = 3200;
const PREVIEW_MAX_PIXELS = 8_000_000;

function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return "0MB";
  }

  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))}KB`;
  }

  return `${(bytes / 1024 / 1024).toFixed(1)}MB`;
}

function validatePreviewImageFile(file) {

  if (!file) {
    return true;
  }

  const allowedTypes =
    [
      "image/jpeg",
      "image/png",
      "image/webp"
    ];

  if (!allowedTypes.includes(file.type)) {
    alert("募集画像は JPG / PNG / WebP を選択してください。");
    return false;
  }

  if (file.size > PREVIEW_SOURCE_MAX_BYTES) {
    alert("募集画像は20MB以下を選択してください。\n大きな画像は選択後に自動で最適化されます。");
    return false;
  }

  return true;
}

function loadPreviewImage(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();

    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(image);
    };

    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("PREVIEW_IMAGE_DECODE_FAILED"));
    };

    image.src = objectUrl;
  });
}

function canvasToPreviewBlob(canvas, mimeType, quality) {
  return new Promise(resolve => {
    canvas.toBlob(resolve, mimeType, quality);
  });
}

function getPreviewResizeScale(width, height) {
  let scale = 1;

  if (width > PREVIEW_MAX_WIDTH) {
    scale = Math.min(scale, PREVIEW_MAX_WIDTH / width);
  }

  if (height > PREVIEW_MAX_HEIGHT) {
    scale = Math.min(scale, PREVIEW_MAX_HEIGHT / height);
  }

  const pixels = width * height;

  if (pixels > PREVIEW_MAX_PIXELS) {
    scale = Math.min(
      scale,
      Math.sqrt(PREVIEW_MAX_PIXELS / pixels)
    );
  }

  return scale;
}

function drawPreviewImageToCanvas(image, width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));

  const context = canvas.getContext("2d", { alpha: false });

  if (!context) {
    throw new Error("PREVIEW_CANVAS_UNAVAILABLE");
  }

  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);

  return canvas;
}

async function optimizePreviewImageFile(file) {
  if (!file) {
    return null;
  }

  if (!validatePreviewImageFile(file)) {
    throw new Error("PREVIEW_IMAGE_INVALID");
  }

  const image = await loadPreviewImage(file);
  const sourceWidth = image.naturalWidth || image.width;
  const sourceHeight = image.naturalHeight || image.height;

  if (!sourceWidth || !sourceHeight) {
    throw new Error("PREVIEW_IMAGE_SIZE_INVALID");
  }

  const initialScale =
    getPreviewResizeScale(sourceWidth, sourceHeight);

  // サイズ・解像度とも十分小さいJPEG/WebPは画質を落とさずそのまま使う。
  if (
    initialScale === 1 &&
    file.size <= PREVIEW_UPLOAD_TARGET_BYTES &&
    (file.type === "image/jpeg" || file.type === "image/webp")
  ) {
    return file;
  }

  let width = Math.max(1, Math.round(sourceWidth * initialScale));
  let height = Math.max(1, Math.round(sourceHeight * initialScale));

  let bestBlob = null;
  let bestMimeType = "image/webp";

  // 品質を段階的に下げ、それでも大きければ寸法を少しずつ縮小する。
  for (let resizeAttempt = 0; resizeAttempt < 7; resizeAttempt++) {
    const canvas =
      drawPreviewImageToCanvas(image, width, height);

    for (const quality of [0.90, 0.82, 0.74, 0.66, 0.58]) {
      let blob =
        await canvasToPreviewBlob(
          canvas,
          "image/webp",
          quality
        );

      // WebP出力に対応していない環境ではJPEGへフォールバック。
      let mimeType = "image/webp";

      if (!blob || blob.type !== "image/webp") {
        blob =
          await canvasToPreviewBlob(
            canvas,
            "image/jpeg",
            quality
          );
        mimeType = "image/jpeg";
      }

      if (!blob) {
        continue;
      }

      if (!bestBlob || blob.size < bestBlob.size) {
        bestBlob = blob;
        bestMimeType = mimeType;
      }

      if (blob.size <= PREVIEW_UPLOAD_TARGET_BYTES) {
        const extension =
          mimeType === "image/webp" ? "webp" : "jpg";

        return new File(
          [blob],
          `recruitment-preview-${Date.now()}.${extension}`,
          {
            type: mimeType,
            lastModified: Date.now()
          }
        );
      }
    }

    width = Math.max(1, Math.round(width * 0.82));
    height = Math.max(1, Math.round(height * 0.82));
  }

  if (!bestBlob || bestBlob.size > 3 * 1024 * 1024) {
    throw new Error("PREVIEW_IMAGE_OPTIMIZE_FAILED");
  }

  const extension =
    bestMimeType === "image/webp" ? "webp" : "jpg";

  return new File(
    [bestBlob],
    `recruitment-preview-${Date.now()}.${extension}`,
    {
      type: bestMimeType,
      lastModified: Date.now()
    }
  );
}


function buildRecruitmentPreviewMedia(
  url,
  previewImageUrl = "",
  xEmbedEnabled = true,
  forcePreviewImage = false
) {

  const platform =
    getRecruitmentPlatform(url);

  // ========================================
  // v13.17 画像優先表示
  // 登録画像がある場合は、掲載先やX埋め込み設定に関係なく
  // 必ず登録画像を最優先で表示する。
  // BlablaLinkの自動キャプチャは画像未選択時だけ取得されるため、
  // 手動画像を登録した場合はその画像がそのまま優先される。
  // forcePreviewImage は旧データ互換のため引数として残す。
  // ========================================
  if (previewImageUrl) {
    return `
      <div class="registration-preview-platform">
        掲載先：${escapeHtml(platform)}
      </div>
      <a
        class="recruitment-preview-link"
        href="${escapeHtml(url)}"
        target="_blank"
        rel="noopener noreferrer"
      >
        <img
          class="recruitment-preview-image"
          src="${escapeHtml(previewImageUrl)}"
          alt="${escapeHtml(platform)}募集記事の登録画像"
          loading="lazy"
        >
      </a>
    `;
  }

  // 登録画像が無いXだけ、X埋め込みを表示する。
  if (platform === "X") {

    const postId =
      getXPostId(url);

    if (xEmbedEnabled !== false) {
      return `
        <div
          class="x-embed"
          data-post-id="${escapeHtml(postId || "")}"
          data-preview-image-url=""
          data-recruitment-url="${escapeHtml(url || "")}"
        ></div>
      `;
    }

    return `
      <div class="x-embed-error">
        <strong>🙈 X埋め込み表示はOFFです</strong><br>
        <span>下のボタンから募集記事を確認できます。</span>
      </div>
    `;
  }

  // BlablaLink / Discord / その他で画像が無い場合。
  return `
    <div class="registration-preview-platform">
      掲載先：${escapeHtml(platform)}
    </div>
    <div class="recruitment-preview-empty">
      画像なし（任意）<br>
      下のボタンから募集記事を確認できます。
    </div>
  `;
}



// ========================================
// 募集画像アップロード
// ========================================

async function uploadRecruitmentPreviewImage(
  type,
  recruitmentId,
  passHash,
  file
) {

  if (!file) {
    return null;
  }

  const extMap = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp"
  };

  const ext =
    extMap[file.type] || "jpg";

  const safeType =
    type === "union"
      ? "union"
      : "commander";

  const objectPath =
    `${safeType}/${recruitmentId}/${Date.now()}.${ext}`;

  const { error: uploadError } =
    await sb.storage
      .from("recruitment-previews")
      .upload(
        objectPath,
        file,
        {
          cacheControl: "3600",
          upsert: false,
          contentType: file.type
        }
      );

  if (uploadError) {
    throw uploadError;
  }

  const { data: publicData } =
    sb.storage
      .from("recruitment-previews")
      .getPublicUrl(objectPath);

  const publicUrl =
    publicData?.publicUrl || "";

  if (!publicUrl) {
    throw new Error("PREVIEW_PUBLIC_URL_FAILED");
  }

  const { error: attachError } =
    await sb.rpc(
      "set_recruitment_preview_image",
      {
        p_type: safeType,
        p_id: recruitmentId,
        p_pass_hash: passHash,
        p_preview_image_url: publicUrl
      }
    );

  if (attachError) {
    throw attachError;
  }

  return publicUrl;
}


async function uploadDiscordManageV1PreviewImage(
  recruitmentId,
  sessionHash,
  file
) {
  if (!file) return null;

  const extMap = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp"
  };
  const ext = extMap[file.type] || "jpg";
  const objectPath = "union/" + recruitmentId + "/" + Date.now() + "." + ext;

  const { error: uploadError } = await sb.storage
    .from("recruitment-previews")
    .upload(objectPath, file, {
      cacheControl: "3600",
      upsert: false,
      contentType: file.type
    });
  if (uploadError) throw uploadError;

  const { data: publicData } = sb.storage
    .from("recruitment-previews")
    .getPublicUrl(objectPath);
  const publicUrl = publicData?.publicUrl || "";
  if (!publicUrl) throw new Error("PREVIEW_PUBLIC_URL_FAILED");

  const { data, error: attachError } = await sb.rpc(
    "set_discord_union_manage_preview_v1",
    {
      p_session_hash: sessionHash,
      p_recruitment_id: String(recruitmentId),
      p_preview_image_url: publicUrl
    }
  );
  if (attachError || data !== true) throw attachError || new Error("PREVIEW_ATTACH_FAILED");
  return publicUrl;
}

async function uploadDiscordRepublishV2PreviewImage(
  recruitmentId,
  tokenHash,
  file
) {

  if (!file) {
    return null;
  }

  const extMap = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp"
  };

  const ext =
    extMap[file.type] || "jpg";

  const objectPath =
    `union/${recruitmentId}/${Date.now()}.${ext}`;

  const { error: uploadError } =
    await sb.storage
      .from("recruitment-previews")
      .upload(
        objectPath,
        file,
        {
          cacheControl: "3600",
          upsert: false,
          contentType: file.type
        }
      );

  if (uploadError) {
    throw uploadError;
  }

  const { data: publicData } =
    sb.storage
      .from("recruitment-previews")
      .getPublicUrl(objectPath);

  const publicUrl =
    publicData?.publicUrl || "";

  if (!publicUrl) {
    throw new Error("PREVIEW_PUBLIC_URL_FAILED");
  }

  const { error: attachError } =
    await sb.rpc(
      "set_discord_union_republish_preview_v2",
      {
        p_token_hash: tokenHash,
        p_preview_image_url: publicUrl
      }
    );

  if (attachError) {
    throw attachError;
  }

  return publicUrl;
}



// ========================================
// 日付
// ========================================

function formatManageExpiryJst(value) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "--";
  return new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false
  }).format(date) + "（JST）";
}

function formatDate(date) {

  return new Intl.DateTimeFormat(
    "ja-JP",
    {
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }
  ).format(
    new Date(date)
  );

}

// ========================================
// 表示テストモード
// ?badgeTest=1    → NEW + 期限警告を両方表示
// ?newTest=1      → NEWだけ強制表示
// ?deadlineTest=1 → 期限警告だけ強制表示
// ※本番の判定ロジックには影響しません
// ========================================

const displayTestParams =
  new URLSearchParams(
    window.location.search
  );

const forceNewBadge =
  displayTestParams.get("badgeTest") === "1"
  ||
  displayTestParams.get("newTest") === "1";

const forceExpiryWarning =
  displayTestParams.get("badgeTest") === "1"
  ||
  displayTestParams.get("deadlineTest") === "1";


// ========================================
// NEW表示
// 登録から24時間以内
// ========================================

function isNewRecruitment(createdAt) {

  if (forceNewBadge) {
    return true;
  }

  const createdTime =
    new Date(createdAt).getTime();

  if (!Number.isFinite(createdTime)) {
    return false;
  }

  const diff =
    Date.now() - createdTime;

  return (
    diff >= 0 &&
    diff < 24 * 60 * 60 * 1000
  );

}

// ========================================
// ユニオンランク色分け
// ========================================

function getUnionRankClass(rank) {

  const classes = {

    "チャレンジャー":
      "challenger",

    "ダイヤ":
      "diamond",

    "プラチナ":
      "platinum",

    "ゴールド":
      "gold",

    "シルバー":
      "silver",

    "駆け出しユニオン":
      "rookie"

  };

  return classes[rank] ||
    "default";

}


// ========================================
// PASS生成
// 8文字
// ========================================

function generatePass() {

  const chars =
    "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

  const random =
    new Uint32Array(8);

  crypto.getRandomValues(
    random
  );

  return Array.from(
    random,
    number =>
      chars[
        number % chars.length
      ]
  ).join("");

}


// ========================================
// PASSハッシュ
// ========================================

async function sha256(text) {

  const data =
    new TextEncoder()
      .encode(text);

  const hash =
    await crypto.subtle.digest(
      "SHA-256",
      data
    );

  return Array.from(
    new Uint8Array(hash)
  )
    .map(
      byte =>
        byte
          .toString(16)
          .padStart(
            2,
            "0"
          )
    )
    .join("");

}


function getDiscordRepublishV2TokenFromUrl() {

  const hashText =
    String(window.location.hash || "")
      .replace(/^#/, "");

  const hashParams =
    new URLSearchParams(hashText);

  return String(
    hashParams.get(DISCORD_REPUBLISH_V2_PARAM) || ""
  ).trim();
}

function getDiscordManageV1TokenFromUrl() {
  const hashText = String(window.location.hash || "").replace(/^#/, "");
  const hashParams = new URLSearchParams(hashText);
  return String(hashParams.get(DISCORD_MANAGE_V1_PARAM) || "").trim();
}

function createDiscordManageSessionSeed() {
  const bytes = new Uint8Array(32);
  window.crypto.getRandomValues(bytes);
  return Array.from(bytes).map(v => v.toString(16).padStart(2, "0")).join("");
}


// ========================================
// Supabaseエラーを文字列化
// ========================================

function getErrorText(error) {

  if (!error) {
    return "";
  }

  return [

    error.message,
    error.details,
    error.hint,
    error.code

  ]
    .filter(Boolean)
    .join(" ");

}


// ========================================
// X投稿ID取得
// X / Twitter のURLだけ対象
// ========================================

function getXPostId(value) {

  try {

    const parsed =
      new URL(value);

    const host =
      parsed.hostname
        .toLowerCase()
        .replace(/^www\./, "");

    if (
      host !== "x.com"
      &&
      host !== "twitter.com"
    ) {
      return null;
    }

    const match =
      parsed.pathname.match(
        /\/status\/(\d+)/
      );

    return match
      ? match[1]
      : null;

  } catch {

    return null;

  }

}


// ========================================
// X投稿埋め込み
// 各投稿を独立・並列で読み込む
// 1件が削除済み / Not found でも
// 他の投稿の読み込みを止めない
// ========================================

// 公開X収集カードだけ、埋め込み失敗後30分ごとに復帰を試す。
// 開いているブラウザ内だけで動き、X API / Gemini は呼ばない。
const X_EMBED_RECOVERY_INTERVAL_MS = 30 * 60 * 1000;
const X_EMBED_INITIAL_RETRY_MS = 3000;
// 募集一覧は表示中のペインだけ、最大4件ずつ公式埋め込みを開始する。
// 切り替えても読み込み済みiframeをDOMから取り外さない。
const X_EMBED_LIST_CONCURRENCY = 4;
let xEmbedPumpTimer = null;
let xEmbedSdkTimer = null;

function isRecruitmentEmbedActive(target) {
  const pane = target.closest("[data-recruitment-pane]");
  return !pane || (!pane.hidden && !document.hidden &&
    document.getElementById("listPage")?.classList.contains("active"));
}

// iframeの高さは非表示中に0になる。失敗判定・再試行は表示に戻ってから行う。
function runOrDeferXEmbed(target, callback) {
  if (!target.isConnected) return;
  if (isRecruitmentEmbedActive(target)) callback();
  else target._xEmbedResume = callback;
}

function requestRecruitmentEmbedPump() {
  if (xEmbedPumpTimer !== null) return;
  xEmbedPumpTimer = setTimeout(() => {
    xEmbedPumpTimer = null;
    pumpRecruitmentEmbeds();
  }, 0);
}

function pumpRecruitmentEmbeds() {
  const pane = getRecruitmentPane();
  if (!pane || !isRecruitmentEmbedActive(pane) || !window.twttr?.widgets?.createTweet) return;
  const targets = [...pane.querySelectorAll(".x-embed")];
  for (const target of targets) {
    if (!target.isConnected || !target._xEmbedResume) continue;
    const resume = target._xEmbedResume;
    target._xEmbedResume = null;
    resume();
  }
  const shell = getMobileScrollShell();
  const viewport = shell ? shell.getBoundingClientRect() : {top:0, bottom:window.innerHeight};
  const priority = target => {
    const card=target.closest("article.card");
    // 失敗済みユニオンの裏側での再試行は、閲覧中の未読投稿の後に回す。
    if(card?.dataset.xEmbedSuppressed==="true") return Number.MAX_SAFE_INTEGER;
    const rect = (card || target).getBoundingClientRect();
    return Math.max(0, rect.top - viewport.bottom, viewport.top - rect.bottom);
  };
  const pending = targets.filter(target => target.isConnected &&
    (!target.dataset.loaded || target._xEmbedRecoveryRequested))
    .map((target, index) => ({target, index, distance:priority(target)}))
    .sort((a,b) => a.distance-b.distance || a.index-b.index);
  let slots = X_EMBED_LIST_CONCURRENCY - targets.filter(t => t.isConnected && t.dataset.loaded === "loading").length;
  for (const {target} of pending) {
    if (slots <= 0) break;
    const recovery = Boolean(target._xEmbedRecoveryRequested);
    target._xEmbedRecoveryRequested = false;
    renderSingleXEmbed(target, 0, recovery);
    if (target.dataset.loaded === "loading") slots--;
  }
}

function queueFailedXEmbedRetry(target, force=false) {
  if (!target?.isConnected || !isRecruitmentEmbedActive(target) ||
      target.dataset.loaded !== "failed" || target._xEmbedRecoveryRequested) return false;
  const now = Date.now();
  if (!force && now < Number(target.dataset.nextRetryAt || 0)) return false;
  target.dataset.nextRetryAt = String(now + X_EMBED_RECOVERY_INTERVAL_MS);
  target._xEmbedRecoveryRequested = true;
  target._xEmbedSdkUnavailable = false;
  return true;
}

function retryFailedXCollectedEmbeds({force=false}={}) {
  if (document.hidden || !document.getElementById("listPage")?.classList.contains("active")) return;
  if (!force && !window.twttr?.widgets?.createTweet) return;
  document.querySelectorAll('.x-collected-embed[data-loaded="failed"]').forEach(target =>
    queueFailedXEmbedRetry(target,force || Boolean(target._xEmbedSdkUnavailable)));
  if(force) renderXEmbeds();
  else requestRecruitmentEmbedPump();
}

// DOMの簡単な状態確認だけを1分ごとに実施。埋め込み通信は失敗カードのみ30分に1回。
setInterval(retryFailedXCollectedEmbeds, 60 * 1000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) {
    updateXListedCountdowns();
    if (document.getElementById("listPage")?.classList.contains("active")) renderXEmbeds();
    retryFailedXCollectedEmbeds();
  }
});

// X LISTEDはカード作成時点で保存済み本文を表示。埋め込みは非表示の領域で検査し、
// 成功した場合だけ切り替える。通常募集のX埋め込みは従来どおり。
function buildXCollectedTextHtml(url, excerpt, author, slv) {
  if (!excerpt.trim()) {
    return `<div class="x-embed-error"><strong>Not found</strong><div style="margin-top:8px;color:#aaa;font-size:13px;">X投稿を表示できませんでした。</div><a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;margin-top:12px;">Xで元の投稿を開く ↗</a></div>`;
  }
  return `
    <div class="x-saved-text" style="padding:18px 16px;background:#101013;border:1px solid #333;border-radius:12px;overflow-wrap:anywhere;">
      <div style="font-size:12px;color:#aaa;margin-bottom:12px;">X投稿の本文</div>
      ${author ? `<div style="font-size:13px;color:#ccc;margin-bottom:8px;">${escapeHtml(author.startsWith('@') ? author : '@' + author)}${slv ? ' ・ SLV ' + escapeHtml(slv) : ''}</div>` : (slv ? `<div style="font-size:13px;color:#ccc;margin-bottom:8px;">SLV ${escapeHtml(slv)}</div>` : '')}
      <div style="white-space:pre-wrap;line-height:1.7;font-size:14px;color:#eee;">${escapeHtml(excerpt || '投稿本文を取得できませんでした。Xで元の投稿を確認してください。')}</div>
      <a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;margin-top:16px;color:#eee;text-decoration:underline;">Xで元の投稿を開く ↗</a>
    </div>`;
}

function buildXListedSourceLink(url, pending=false) {
  return `<div class="x-listed-source-link">${pending?'<div class="x-embed-loading-status">X投稿を読み込み中…</div>':""}<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">Xで元の投稿を開く ↗</a></div>`;
}

function getXCollectedTextHtml(target) {
  if (target.dataset.xListingKind === "union") {
    return buildXListedSourceLink(target.dataset.recruitmentUrl || "");
  }
  return buildXCollectedTextHtml(
    target.dataset.recruitmentUrl || "",
    target.dataset.textExcerpt || "",
    target.dataset.authorHandle || "",
    target.dataset.slv || ""
  );
}

function showXEmbedFallback(target) {
  if (!target || !target.isConnected) return;
  target.dataset.loaded = "failed";
  target._xEmbedResume = null;
  target._xEmbedRecoveryRequested = false;
  requestRecruitmentEmbedPump();
  if (target.classList.contains("x-collected-embed")) {
    // ユニオンだけ公式埋め込み失敗時は表示取り下げ。DOMと掲載データは保持し、
    // 期限内に公式埋め込みが復帰した場合は同じカードを再表示する。
    target.dataset.nextRetryAt = String(Date.now() + X_EMBED_RECOVERY_INTERVAL_MS);
    if(target.dataset.xListingKind === "union") {
      const card=target.closest(".x-collected-card");
      if(card){
        const width=card.getBoundingClientRect().width;
        if(Number.isFinite(width)&&width>0)card.style.setProperty("--x-embed-recovery-width",width+"px");
        card.dataset.xEmbedSuppressed="true";
        // 新旧HTMLのキャッシュが混在しても取り下げ状態を維持する。
        card.style.display="none";
        card.classList.remove("x-embed-pending");
        card.classList.remove("x-embed-recovering");
        card.inert=true;
        card.setAttribute("aria-hidden","true");
      }
      target.innerHTML=buildXListedSourceLink(target.dataset.recruitmentUrl || "");
      syncRecruitmentPaneEmpty(card?.closest("[data-recruitment-pane]"));
      return;
    }
    target.innerHTML = getXCollectedTextHtml(target);
    return;
  }
  const url = target.dataset.recruitmentUrl || "";
  const previewImageUrl = target.dataset.previewImageUrl || "";
  if (previewImageUrl) {
    target.innerHTML = `
      <div class="registration-preview-platform">掲載先：X</div>
      <a class="recruitment-preview-link" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">
        <img class="recruitment-preview-image" src="${escapeHtml(previewImageUrl)}" alt="X募集記事の登録画像" loading="lazy">
      </a>`;
    return;
  }
  target.innerHTML = `<div class="x-embed-error"><strong>X投稿を埋め込み表示できません</strong><br><a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">Xで投稿を開く ↗</a></div>`;
}

function renderXCollectedEmbed(target, attempt = 0, recovery = false) {
  if (!target || !target.isConnected) return;
  if (attempt === 0 && (target.dataset.loaded === "true" || target.dataset.loaded === "loading" || (target.dataset.loaded === "failed" && !recovery))) return;
  const postId = target.dataset.postId;
  if (!postId || !window.twttr?.widgets?.createTweet) {
    showXEmbedFallback(target);
    return;
  }
  target.dataset.loaded = "loading";
  const card=target.closest(".x-collected-card");
  // 非表示のまま幅・高さの計測ができる絶対配置に切り替え、通常の一覧には出さない。
  if(card?.dataset.xEmbedSuppressed==="true")card.classList.add("x-embed-recovering");
  const token = (target._xEmbedToken || 0) + 1;
  target._xEmbedToken = token;
  const current = () => target.isConnected && target._xEmbedToken === token;
  // 指揮官は既存の保存本文、ユニオンは元投稿リンクを維持し、公式iframe完成後だけ切り替える。
  if (!target.querySelector(".x-saved-text, .x-embed-error, .x-listed-source-link")) {
    target.innerHTML = getXCollectedTextHtml(target);
  }
  target.style.position = "relative";
  const stage = document.createElement("div");
  stage.style.cssText = "position:absolute;top:0;left:0;width:100%;opacity:0;pointer-events:none;z-index:-1;";
  stage.setAttribute("aria-hidden", "true");
  target.appendChild(stage);
  let settled = false;
  const fail = () => {
    if (settled || !current()) return;
    settled = true;
    stage.remove();
    if (target.dataset.xListingKind === "union") {
      // 1回目の失敗で空カードを取り下げ、並列枠もすぐ解放する。
      // その後の1回だけの確認は通常の未読投稿の後に、非表示で行う。
      showXEmbedFallback(target);
      if (attempt === 0 && !recovery) {
        setTimeout(() => {
          if (!current() || target.dataset.loaded !== "failed") return;
          target._xEmbedRecoveryRequested = true;
          requestRecruitmentEmbedPump();
        }, X_EMBED_INITIAL_RETRY_MS);
      }
      return;
    }
    // 指揮官は従来どおり保存本文を維持して1回だけ再試行。
    if (!recovery) target.innerHTML = getXCollectedTextHtml(target);
    if (attempt === 0) {
      setTimeout(() => { if (current()) runOrDeferXEmbed(target, () => { if (current()) renderXCollectedEmbed(target, 1, true); }); }, 3000);
    } else {
      showXEmbedFallback(target);
    }
  };
  const timeoutId = setTimeout(fail, 12000);
  let result;
  try {
    result = window.twttr.widgets.createTweet(postId, stage, { theme:"dark", align:"center", conversation:"none" });
  } catch (error) {
    clearTimeout(timeoutId);
    console.warn("X投稿埋め込み失敗", error);
    fail();
    return;
  }
  Promise.resolve(result).then(tweetElement => {
    clearTimeout(timeoutId);
    if (!current() || settled) return;
    if (!tweetElement) { fail(); return; }
    // 正常なiframeは高さが確定し次第すぐ表示する。
    // まだ小さい場合のみ最大2.5秒待ち、Not found疑いなら現在の表示を維持する。
    const verifyEmbed = (elapsed = 0) => {
      if (!current() || settled) return;
      if (!isRecruitmentEmbedActive(target)) {
        target._xEmbedResume = () => verifyEmbed(elapsed);
        return;
      }
      const iframe = stage.querySelector("iframe");
      const height = iframe?.getBoundingClientRect().height || 0;
      if (iframe && height >= 170) {
        settled = true;
        // 読み込み済みiframeを含むstageを取り外すと、ブラウザが再読み込みすることがある。
        // stageは同じ親に置いたまま、プレースホルダーだけ除去する。
        for (const child of [...target.childNodes]) if (child !== stage) child.remove();
        stage.style.cssText = "position:static;opacity:1;pointer-events:auto;z-index:auto;width:100%;";
        stage.removeAttribute("aria-hidden");
        card?.classList.remove("x-embed-pending");
        if(card?.dataset.xEmbedSuppressed==="true"){
          delete card.dataset.xEmbedSuppressed;
          card.classList.remove("x-embed-recovering");
          card.style.removeProperty("--x-embed-recovery-width");
          card.style.removeProperty("display");
          card.inert=false;
          card.removeAttribute("aria-hidden");
          syncRecruitmentPaneEmpty(card.closest("[data-recruitment-pane]"));
        }
        target.dataset.loaded = "true";
        requestRecruitmentEmbedPump();
        return;
      }
      if (elapsed >= 2500) { fail(); return; }
      const wait = Math.min(250, 2500 - elapsed);
      setTimeout(() => verifyEmbed(elapsed + wait), wait);
    };
    verifyEmbed();
  }).catch(error => {
    clearTimeout(timeoutId);
    console.warn("X投稿埋め込み失敗", error);
    fail();
  });
}

function renderSingleXEmbed(target, attempt = 0, recovery = false) {
  if (!target || !target.isConnected) return;
  if (target.classList.contains("x-collected-embed")) {
    renderXCollectedEmbed(target, attempt, recovery);
    return;
  }
  // 登録者自身が掲載した通常カードの挙動は変更しない。
  if (attempt === 0 && (target.dataset.loaded === "true" || target.dataset.loaded === "loading" || target.dataset.loaded === "failed")) return;
  const postId = target.dataset.postId;
  if (!postId || !window.twttr?.widgets?.createTweet) { showXEmbedFallback(target); return; }
  target.dataset.loaded = "loading";
  target.replaceChildren();
  const token = (target._xEmbedToken || 0) + 1;
  target._xEmbedToken = token;
  const current = () => target.isConnected && target._xEmbedToken === token;
  const fail = () => {
    if (!current()) return;
    if (attempt === 0) setTimeout(() => {
      if (current() && target.dataset.loaded === "loading") runOrDeferXEmbed(target, () => {
        if (current() && target.dataset.loaded === "loading") renderSingleXEmbed(target, 1);
      });
    }, 3000);
    else showXEmbedFallback(target);
  };
  let finished = false;
  const timeoutId = setTimeout(() => { if (!finished) fail(); }, 12000);
  try {
    Promise.resolve(window.twttr.widgets.createTweet(postId, target, {theme:"dark",align:"center",conversation:"none"})).then(tweetElement => {
      finished = true;
      clearTimeout(timeoutId);
      if (!current()) return;
      if (!tweetElement) { fail(); return; }
      target.dataset.loaded = "true";
      target._xEmbedResume = null;
      requestRecruitmentEmbedPump();
    }).catch(error => { finished = true; clearTimeout(timeoutId); console.warn("X投稿埋め込み失敗", error); fail(); });
  } catch (error) { clearTimeout(timeoutId); console.warn("X投稿埋め込み失敗", error); fail(); }
}

// 画面に近い投稿を優先。残りも4件並列で完了ごとに次へ進める。
// 登録・管理のプレビューは従来どおり即時表示する。
function renderXEmbeds(retry = 0) {
  if (!window.twttr?.widgets?.createTweet) {
    if (retry < 10) {
      if (xEmbedSdkTimer === null) xEmbedSdkTimer = setTimeout(() => {
        xEmbedSdkTimer = null;
        renderXEmbeds(retry + 1);
      }, 500);
    } else {
      document.querySelectorAll('.x-embed').forEach(target => {
        if (isRecruitmentEmbedActive(target) && (!target.dataset.loaded || target._xEmbedRecoveryRequested)) {
          // SDK自体の遅延は投稿固有エラーではない。SDK起動時に優先して復帰する。
          if (target.classList.contains("x-collected-embed")) target._xEmbedSdkUnavailable = true;
          showXEmbedFallback(target);
        }
      });
    }
    return;
  }
  clearTimeout(xEmbedSdkTimer);
  xEmbedSdkTimer = null;
  document.querySelectorAll('.x-collected-embed[data-loaded="failed"]').forEach(target => {
    if(target._xEmbedSdkUnavailable && isRecruitmentEmbedActive(target)) queueFailedXEmbedRetry(target,true);
  });
  document.querySelectorAll('.x-embed').forEach(target => {
    if (!target.closest("[data-recruitment-pane]")) renderSingleXEmbed(target);
  });
  pumpRecruitmentEmbeds();
}
// 遅れて読み込まれた公式SDKは、30分の投稿別クールダウンを待たず復帰させる。
document.querySelector('script[src="https://platform.twitter.com/widgets.js"]')?.addEventListener("load", () => renderXEmbeds());


// ========================================
// ページ切替
//
// ★重要
// プログラムから一覧へ戻った場合も
// 登録・締切モードを確実に解除
// ========================================

// UM_PUSH_EXPIRY_MANAGE_V3 — 通知リンクなしでも、期限48時間以内なら最初に案内する。
// 通常のPASS管理・Discord管理画面は変更しない。延長は本人がボタンで確定する。
let expiryLandingOfferedThisVisit = false;
let expiryLandingChecking = false;
async function openExpiryPushLandingOnce() {
  if (expiryLandingOfferedThisVisit || expiryLandingChecking) return;
  const url = new URL(location.href);
  const fromPush = url.searchParams.get("um_push") === "expiry_48h";
  let preloadedManage = null;

  if (fromPush) {
    url.searchParams.delete("um_push");
    history.replaceState(history.state, "", url.toString());
  } else {
    // 他人の閲覧、未連携端末、登録・PASS操作中には割り込まない。
    if (document.hidden || !localStorage.getItem(WEB_PUSH_MANAGE_TOKEN_KEY)) return;
    if (document.body.classList.contains("register-mode") || document.body.classList.contains("manage-mode")) return;
    const hash = new URLSearchParams(location.hash.replace(/^#/, ""));
    if (hash.has(DISCORD_MANAGE_V1_PARAM) || hash.has(DISCORD_REPUBLISH_V2_PARAM)) return;
    expiryLandingChecking = true;
    try {
      const response = await callWebPushManage("manage_get");
      const managed = response?.managed;
      if (!response?.authorized || managed?.type !== "union" || !managed?.membership_id) return;
      const remaining = new Date(managed.member_expires_at || managed.expires_at).getTime() - Date.now();
      if (!Number.isFinite(remaining) || remaining <= 0 || remaining > 48 * 60 * 60 * 1000) return;
      preloadedManage = response;
    } catch (_) {
      // 接続障害時に通常のサイト表示を妨げない。
      return;
    } finally {
      expiryLandingChecking = false;
    }
    if (document.hidden || document.body.classList.contains("register-mode") || document.body.classList.contains("manage-mode")) return;
  }
  if (expiryLandingOfferedThisVisit || document.getElementById("umExpiryPushScreen")) return;
  expiryLandingOfferedThisVisit = true;

  const overlay = document.createElement("section");
  overlay.id = "umExpiryPushScreen";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-labelledby", "umExpiryPushTitle");
  overlay.style.cssText = "position:fixed;inset:0;z-index:2147483647;background:#f6f8fb;overflow-y:auto;overscroll-behavior:contain;padding:clamp(18px,5vw,48px) 18px;box-sizing:border-box;display:grid;place-items:center;font-family:'Noto Sans JP',sans-serif;color:#222428;";
  overlay.innerHTML = `
    <div style="width:min(100%,460px);background:#fff;border:1px solid #e4e8ee;border-radius:12px;padding:clamp(22px,5vw,38px);box-sizing:border-box;box-shadow:0 16px 48px rgba(25,53,84,.09)">
      <div style="font-family:'Teko',sans-serif;color:var(--cyan,#1ab0f1);font-size:22px;font-weight:500;letter-spacing:.06em;line-height:1">UNION MATCH / PUSH NOTICE</div>
      <h1 id="umExpiryPushTitle" style="font-family:'Noto Sans JP',sans-serif;font-size:clamp(21px,5vw,27px);font-weight:800;line-height:1.5;margin:14px 0 12px">掲載期限の14日延長</h1>
      <p id="umExpiryPushMessage" role="status" aria-live="polite" style="font-size:14px;line-height:1.8;color:#646b73;margin:0 0 20px;overflow-wrap:anywhere">登録情報を確認しています…</p>
      <div id="umExpiryPushDetails" hidden style="border-top:1px solid #e7ebef;border-bottom:1px solid #e7ebef;padding:16px 0;margin:0 0 20px;font-size:14px;line-height:2">
        <div>ユニオン名：<strong id="umExpiryPushName"></strong></div>
        <div><span id="umExpiryPushDateLabel">現在の期限</span>：<strong id="umExpiryPushDate"></strong></div>
      </div>
      <button id="umExpiryPushRenew" type="button" hidden disabled style="width:100%;min-height:52px;border:0;border-radius:8px;background:var(--cyan,#1ab0f1);color:#fff;font-size:15px;font-weight:800;cursor:pointer">14日延長する</button>
      <button id="umExpiryPushManage" type="button" style="width:100%;min-height:46px;margin-top:12px;border:1px solid var(--cyan,#1ab0f1);border-radius:8px;background:#fff;color:var(--cyan-dark,#159ac8);font-size:14px;cursor:pointer">通常のPASS管理へ</button>
      <button id="umExpiryPushClose" type="button" style="width:100%;min-height:40px;margin-top:8px;border:0;background:transparent;color:#626b73;font-size:13px;cursor:pointer">サイトへ戻る</button>
    </div>`;
  document.body.appendChild(overlay);
  const get = id => overlay.querySelector("#" + id);
  const message = get("umExpiryPushMessage");
  const renewButton = get("umExpiryPushRenew");
  const close = () => overlay.remove();
  get("umExpiryPushClose").addEventListener("click", close);
  get("umExpiryPushManage").addEventListener("click", () => {
    close();
    showPage("manage");
  });

  try {
    const response = preloadedManage || await callWebPushManage("manage_get");
    if (!overlay.isConnected) return;
    const managed = response?.managed;
    if (!response?.authorized || managed?.type !== "union" || !managed?.membership_id) {
      throw new Error("端末認証を確認できませんでした。");
    }
    const expiry = new Date(managed.member_expires_at || managed.expires_at);
    if (!Number.isFinite(expiry.getTime())) throw new Error("掲載期限を確認できませんでした。");
    get("umExpiryPushName").textContent = managed.name || "ユニオン";
    get("umExpiryPushDate").textContent = expiry.toLocaleString("ja-JP", {year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit"});
    get("umExpiryPushDetails").hidden = false;
    const remaining = expiry.getTime() - Date.now();
    if (remaining <= 0) {
      message.textContent = "掲載期限を過ぎています。通常のPASS管理をご確認ください。";
      return;
    }
    // 延長済み通知の再タップでは再延長しない。期限間近に限り実行可能。
    if (remaining > 72 * 60 * 60 * 1000) {
      message.textContent = "現在の掲載期限にはまだ余裕があります。期限が近づくと、この画面から14日間延長できます。";
      return;
    }
    message.textContent = "募集内容・募集状態は変更せず、掲載期限を本日から14日後に更新します。";
    renewButton.hidden = false;
    renewButton.disabled = false;
    let submitted = false;
    renewButton.addEventListener("click", async () => {
      if (submitted) return;
      if (!window.confirm("掲載期限を本日から14日後に延長します。よろしいですか？")) return;
      submitted = true;
      renewButton.disabled = true;
      renewButton.textContent = "延長しています…";
      try {
        // 再掲載用 manage_renew ではなく、利用期限の確認・延長専用 renew を使う。
        const result = await callWebPushManage("renew");
        if (!result?.renewed || !result?.expires_at) throw new Error("延長結果を確認できませんでした。");
        if (!overlay.isConnected) return;
        const next = new Date(result.expires_at);
        get("umExpiryPushDate").textContent = Number.isFinite(next.getTime())
          ? next.toLocaleString("ja-JP", {year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit"})
          : "更新済み";
        get("umExpiryPushDateLabel").textContent = "更新後の期限";
        message.textContent = "掲載期限を14日延長しました。募集内容・募集状態は変更していません。";
        renewButton.hidden = true;
      } catch (error) {
        if (!overlay.isConnected) return;
        message.textContent = "延長結果を確認できませんでした（" + String(error?.message || "通信エラー") + "）。通常のPASS管理で期限をご確認ください。";
        renewButton.hidden = true; // 不明な通信結果で二重更新しない
      }
    });
  } catch (error) {
    if (!overlay.isConnected) return;
    message.textContent = "通知端末の認証を確認できませんでした（" + String(error?.message || "通信エラー") + "）。通常のPASS管理をご利用ください。";
  }
}
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", openExpiryPushLandingOnce, {once:true});
} else {
  queueMicrotask(openExpiryPushLandingOnce);
}
// 起動済みのホーム画面に戻った時も期限を確認。案内はこの訪問中に一度だけ表示。
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) openExpiryPushLandingOnce();
});
function showPage(name) {
  if (name === "manage") {
    // Do not retain a previous auto-auth status when entering PASS normally.
    showWebPushManageStatus("");
    queueMicrotask(() => { openWebPushManageIfAuthorized(); });
  }

  // 登録・締切モード
  document.body.classList.toggle(
    "register-mode",
    name === "register"
  );

  document.body.classList.toggle(
    "manage-mode",
    name === "manage"
  );


  // 全ページを一旦閉じる
  document
    .querySelectorAll(".page")
    .forEach(page => {
      page.classList.remove("active");
    });


  // 登録・締切ページも確実に閉じる
  const registerPage =
    document.getElementById("registerPage");

  const managePage =
    document.getElementById("managePage");

  registerPage?.classList.remove("active");
  managePage?.classList.remove("active");


  // 指定ページだけ開く
  const page =
    document.getElementById(`${name}Page`);

  if (page) {
    page.classList.add("active");
  }


  // 募集一覧へ戻る時は
  // 登録・締切を完全に解除
  if (name === "list") {

    document.body.classList.remove(
      "register-mode",
      "manage-mode"
    );

    registerPage?.classList.remove("active");
    managePage?.classList.remove("active");
  }


  // 下部ナビ
  document
    .querySelectorAll("#bottomNav .um-footer-item[data-page]")
    .forEach(button => {

      button.classList.toggle(
        "active",
        button.dataset.page === name
      );

    });


  // 募集一覧
  if (name === "list") {

    loadRecruitments();

    /*
      v40 tablet only:
      footer buttons and top drawer use exactly the same immediate list move.
      Smartphone and PC keep their previous behavior.
    */
    if (
      document.documentElement
        .classList
        .contains(
          "tablet-device"
        )
    ) {

      const tabletListPage =
        document.getElementById(
          "listPage"
        );

      if (!tabletListPage) {
        return;
      }

      mobileFooterHideUntilTop =
        false;

      scrollAppElementToTop(
        tabletListPage,
        "auto"
      );

      document
        .getElementById(
          "bottomNav"
        )
        ?.classList
        .add(
          "is-visible"
        );

      return;
    }

    // Change page and scroll in the same turn: no delayed or animated jump.
    const listPage = document.getElementById("listPage");
    if (!listPage) return;

    const mobileShell = getMobileScrollShell();
    if (mobileShell) {
      scrollAppElementToTop(listPage, "instant");
    } else {
      const headerOffset = 76;
      const targetTop = listPage.getBoundingClientRect().top + window.pageYOffset - headerOffset;
      window.scrollTo({ top: Math.max(0, targetTop), behavior: "instant" });
    }

  } else {

    // Page transitions must not perform a visible smooth-scroll adjustment.
    scrollAppToTop("instant");

  }
}


// ========================================
// ページボタン
// ========================================

document
  .querySelectorAll(
    "[data-page]"
  )
  .forEach(
    button => {

      button.addEventListener(
        "click",
        () => {

          showPage(
            button.dataset.page
          );

        }
      );

    }
  );


// ========================================
// 指揮官 / ユニオン検索タブ
// ========================================

let currentSearchType =
  "commander";


const commanderSearchTab =
  $("#commanderSearchTab");

const unionSearchTab =
  $("#unionSearchTab");

const commanderFilterBox =
  $("#commanderFilterBox");

const unionFilterBox =
  $("#unionFilterBox");


function setSearchType(type) {

  currentSearchType =
    type;


  const isCommander =
    type ===
    "commander";


  commanderSearchTab
    ?.classList
    .toggle(
      "active",
      isCommander
    );


  unionSearchTab
    ?.classList
    .toggle(
      "active",
      !isCommander
    );


  commanderFilterBox
    ?.classList
    .toggle(
      "hidden",
      !isCommander
    );


  unionFilterBox
    ?.classList
    .toggle(
      "hidden",
      isCommander
    );


  loadRecruitments();

}


commanderSearchTab
  ?.addEventListener(
    "click",
    () => {

      setSearchType(
        "commander"
      );

    }
  );


unionSearchTab
  ?.addEventListener(
    "click",
    () => {

      setSearchType(
        "union"
      );

    }
  );


// ========================================
// カウントダウン
// ========================================

let countdownTimer =
  null;


function getRemainingTime(expiresAt) {
  const diff = new Date(expiresAt).getTime() - Date.now();

  if (diff <= 0) {
    return { expired: true, text: "掲載終了", className: "danger" };
  }

  const totalMinutes = Math.floor(diff / 60000);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor(totalMinutes % 1440 / 60);
  const minutes = totalMinutes % 60;

  // 通常登録：残り24時間以内。表示テストでも実際の残り時間を維持する。
  if (forceExpiryWarning || diff <= 24 * 60 * 60 * 1000) {
    const remaining = totalMinutes === 0
      ? "1分未満"
      : `${days ? days + "日 " : ""}${hours}時間 ${minutes}分`;
    return { expired: false, text: `⚠ 残り ${remaining}`, className: "deadline-near" };
  }

  let className = "";
  if (days <= 2) className = "danger";
  else if (days <= 6) className = "warning";

  return {
    expired: false,
    text: `⏳ 残り ${days}日 ${hours}時間 ${minutes}分`,
    className
  };
}


function updateCountdowns() {
  updateXListedCountdowns();

  document
    .querySelectorAll(
      "[data-expires]"
    )
    .forEach(
      element => {

        const result =
          getRemainingTime(
            element.dataset.expires
          );


        if (
          result.expired
        ) {

          const card =
            element.closest(
              ".card"
            );


          if (card) {

            card.remove();

          }


          return;

        }


        element.textContent =
          result.text;


        element.className =
          `countdown ${result.className}`;

      }
    );

}


// ========================================
// メッセージ
// ========================================

function showMessage(
  text,
  type = ""
) {

  const message =
    $("#message");


  if (!message) {
    return;
  }


  message.textContent =
    text;


  message.className =
    `message ${type}`;

}


// ========================================
// 空表示
// ========================================

function showEmpty(text) {

  const empty =
    $("#emptyState");


  if (!empty) {
    return;
  }


  empty.classList.remove(
    "hidden"
  );


  const p =
    empty.querySelector(
      "p"
    );


  if (p) {

    p.textContent =
      text;

  }

}


// ========================================
// 卒業ちしかんカウンター
//
// PASS締切
// +
// 14日経過
//
// Supabase側で合算
// ========================================

async function loadGraduatedCommanderCount() {

  const counter =
    $("#graduatedCommanderCount");

  const topCounter =
    $("#graduatedCommanderCountTop");


  if (!sb) {

    return null;

  }


  const {
    data,
    error
  } =
    await sb.rpc(
      "get_graduated_commander_count"
    );


  if (error) {

    console.error(
      "卒業ちしかんカウンター取得エラー",
      error
    );

    return null;

  }


  const count =
    Number(
      Array.isArray(data)
        ? data[0]
        : data
    );


  if (
    !Number.isFinite(
      count
    )
  ) {

    return null;

  }


  // 下側が残っている場合だけ更新
  if (counter) {

    counter.textContent =
      count;

  }


  // TOP側
  if (topCounter) {

    topCounter.textContent =
      count;

  }


  return count;

}


// ========================================
// TOP表示用：現在のサイト登録数 + 公開中のXユニオン募集数。
// 既存の一覧レスポンスを共有し、追加通信・重複判定を行わない。
// ========================================
let activeRegisteredUnionCount = null;
let activeManualRecruitingUnionCount = 0;
let publicXUnionVisibleUntil = [];

function renderUnionCounts(now = Date.now()) {
  const publicXCount = publicXUnionVisibleUntil.filter(until => until > now).length;
  const recruiting = activeManualRecruitingUnionCount + publicXCount;
  // 登録数RPCが失敗した場合、最後の正常値または手動募集中数を使う。
  // 募集総数（Xを含む）をベースにするとXが二重加算されるため使わない。
  const total = (activeRegisteredUnionCount ?? activeManualRecruitingUnionCount) + publicXCount;
  for (const [selector, value] of [
    ["#unionCountTop", recruiting],
    ["#unionCount", recruiting],
    ["#totalUnionCountTop", total]
  ]) {
    const counter = $(selector);
    if (counter && counter.textContent !== String(value)) counter.textContent = String(value);
  }
  return total;
}

function setUnionCountData(unions, xCollectedUnions) {
  activeManualRecruitingUnionCount = unions.length;
  publicXUnionVisibleUntil = xCollectedUnions.map(item => Date.parse(item.display_until));
  renderUnionCounts();
}

async function loadTotalRegisteredUnionCount() {
  const counter = $("#totalUnionCountTop");
  if (!counter) return 0;
  if (!sb) {
    counter.textContent = "0";
    return 0;
  }

  const {data, error} = await sb.rpc("get_active_union_member_count");
  if (error) {
    console.error("現在利用中ユニオン数取得エラー", error);
  } else {
    const total = Number(Array.isArray(data) ? data[0] : data);
    if (Number.isFinite(total) && total >= 0) activeRegisteredUnionCount = total;
  }

  renderUnionCounts();
  return activeRegisteredUnionCount ?? activeManualRecruitingUnionCount;
}


// ========================================
// Xシェア文
// 登録直後の募集情報を宣伝する
// ========================================

function buildXShareText(registration) {

  if (!registration) {

    return "";

  }


  const commonTop =

    "ユニオン・指揮官探し、募集応募まで\n\n" +
    "「NIKKE UNION MATCH」に募集登録しました！\n\n";


  const commonBottom =

    "UNION MATCHをもっと便利にするDiscord BOT機能も利用できます。\n\n" +
    "https://kagetora0812.github.io/nikke-union-match/\n\n" +
    registration.xUrl;


  // ======================================
  // 指揮官
  // ======================================

  if (
    registration.type ===
    "commander"
  ) {

    return (

      commonTop +

      `👤 ${registration.name}\n` +
      `⚡ ${registration.slv}\n\n` +

      commonBottom

    );

  }


  // ======================================
  // ユニオン
  // ======================================

  return (

    commonTop +

    `🏢 ${registration.name}\n` +
    `🏆 ${registration.rank}\n\n` +

    commonBottom

  );

}


// ========================================
// X収集カード 公開表示 helpers
// ========================================

function updateXListedTopCount(count) {

  const stat =
    $("#xListedTopStat");

  const counter =
    $("#xListedCountTop");

  const safeCount =
    Math.max(0, Number(count) || 0);

  if (!stat || !counter) {
    return;
  }

  if (safeCount <= 0) {
    counter.textContent = "";
    stat.classList.add("hidden");
    return;
  }

  counter.textContent =
    String(safeCount);

  stat.classList.remove("hidden");
}


// 指揮官は既存の48時間。ユニオンは公開側から渡された明示的な期限のみ。
// ユニオンの掲載期間をここで決めたり、指揮官の値にフォールバックしたりしない。
function getXListedPeriod(item, kind, now = Date.now()) {
  if (kind !== "commander" && kind !== "union") return null;
  const url = String(item?.source_url || "").trim();
  if (!url || !isXRecruitmentUrl(url)) return null;

  const listedAt = Date.parse(item?.listed_at);
  const expiresAt = kind === "commander"
    ? listedAt + X_LISTED_HOURS * 60 * 60 * 1000
    : Date.parse(item?.expires_at);

  if (!Number.isFinite(listedAt) || !Number.isFinite(expiresAt) ||
      listedAt > now || expiresAt <= now || expiresAt <= listedAt) return null;
  return { url, listedAt, expiresAt };
}

function isPublicXListedCandidate(item) {
  return getXListedPeriod(item, "commander") !== null;
}

function getXListedRemaining(expiresAt, now = Date.now()) {
  const diff = expiresAt - now;
  if (!Number.isFinite(diff) || diff <= 0) return null;
  const totalMinutes = Math.floor(diff / 60000);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor(totalMinutes % 1440 / 60);
  const minutes = totalMinutes % 60;
  // X自動掲載：残り6時間以内。
  const warning = forceExpiryWarning || diff <= 6 * 60 * 60 * 1000;
  const icon = warning ? "⚠" : "⌛";
  const remaining = totalMinutes === 0
    ? "1分未満"
    : `${days ? days + "日 " : ""}${hours}時間 ${minutes}分`;
  return { text: `${icon} 残り ${remaining}`, warning };
}

// 既存の1分おきのカウントダウンを共有。直近の自動掲載期限だけ
// 追加のローカルタイマーで処理し、通信・全一覧の再生成は行わない。
let xListedExpiryTimer = null;
function updateXListedCountdowns() {
  clearTimeout(xListedExpiryTimer);
  xListedExpiryTimer = null;
  const now = Date.now();
  renderUnionCounts(now);
  let nextExpiry = Infinity;
  let removed = false;
  const list = document.getElementById("recruitmentList");
  if (!list) return;
  for (const element of list.querySelectorAll("[data-x-listed-expires]")) {
    const expiresAt = Number(element.dataset.xListedExpires);
    const remaining = getXListedRemaining(expiresAt, now);
    const displayUntil=Number(element.dataset.xListedVisibleUntil || expiresAt);
    if (!remaining || !Number.isFinite(displayUntil) || now>=displayUntil) {
      const card = element.closest(".x-collected-card");
      if (card) { card.remove(); removed = true; }
      continue;
    }
    if (element.textContent !== remaining.text) element.textContent = remaining.text;
    element.classList.toggle("deadline-near", remaining.warning);
    nextExpiry = Math.min(nextExpiry, expiresAt, displayUntil);
    const card = element.closest(".x-collected-card");
    const newBadge = card?.querySelector(".new-badge");
    if (newBadge && !isNewRecruitment(card.dataset.listedAt)) newBadge.remove();
  }
  if (removed) {
    syncRecruitmentPaneEmpty(getRecruitmentPane());
    requestRecruitmentEmbedPump();
  }
  if (Number.isFinite(nextExpiry)) {
    xListedExpiryTimer = setTimeout(updateXListedCountdowns, Math.min(2147483647, Math.max(1, nextExpiry - now)));
  }
}


async function loadPublicXListedCandidates() {

  if (!sb) {
    return [];
  }

  const {
    data,
    error
  } =
    await sb.rpc(
      X_LISTED_PUBLIC_RPC,
      {
        p_limit:
          X_LISTED_MAX_ITEMS
      }
    );

  if (error) {
    console.error(
      "X収集記事読み込みエラー",
      error
    );
    return [];
  }

  return (
    Array.isArray(data)
      ? data
      : []
  )
    .filter(
      isPublicXListedCandidate
    )
    .sort(
      (a, b) =>
        new Date(b.listed_at)
        -
        new Date(a.listed_at)
    );
}


// ADMINで元投稿を確認したユニオンだけを取得。本文・画像は保存コピーしない。
async function loadPublicXUnionCandidates() {
  if (!sb) return [];
  try {
    const {data,error}=await sb.rpc("x_union_public_list",{p_limit:X_LISTED_MAX_ITEMS});
    if(error) { console.warn("Xユニオン公開一覧取得エラー"); return []; }
    const now=Date.now();
    return (Array.isArray(data)?data:[]).filter(item=>{
      const period=getXListedPeriod(item,"union",now);
      const until=Date.parse(item.display_until);
      return period && Number.isFinite(until) && until>now && until<=period.expiresAt;
    }).sort((a,b)=>Date.parse(b.listed_at)-Date.parse(a.listed_at));
  } catch { return []; }
}

// 共通カード。ユニオンは公式埋め込みのみ。
function buildXCollectedCard(item, kind = "commander") {
  const period = getXListedPeriod(item, kind);
  if (!period) return "";
  const { url, expiresAt } = period;
  const remaining = getXListedRemaining(expiresAt);
  if (!remaining) return "";
  const newBadge = isNewRecruitment(item.listed_at)
    ? '<span class="new-badge">NEW</span>'
    : "";
  const commanderData = kind === "commander"
    ? `data-text-excerpt="${escapeHtml(item.text_excerpt || "")}"
       data-author-handle="${escapeHtml(item.author_handle || "")}"
       data-slv="${escapeHtml(item.slv || "")}"`
    : "";
  const initialContent = kind === "commander"
    ? buildXCollectedTextHtml(url, item.text_excerpt || "", item.author_handle || "", item.slv || "")
    : buildXListedSourceLink(url,true);

  return `
    <article class="card x-collected-card${kind==="union"?" x-embed-pending":""}" data-listed-at="${escapeHtml(item.listed_at)}">
      <div class="card-head card-head-minimal">
        <div class="card-head-status">
          ${newBadge}
          <div class="countdown x-listed-countdown${remaining.warning ? " deadline-near" : ""}" data-x-listed-expires="${expiresAt}" ${kind==="union" && item.display_until ? `data-x-listed-visible-until="${Date.parse(item.display_until)}"` : ""}>${remaining.text}</div>
        </div>
        <span class="x-listed-badge">● X LISTED</span>
      </div>
      <div class="x-post-area">
        <div class="x-embed x-collected-embed"
          data-x-listing-kind="${kind}"
          data-post-id="${escapeHtml(getXPostId(url) || "")}"
          data-recruitment-url="${escapeHtml(url)}"
          ${commanderData}>
          ${initialContent}
        </div>
      </div>
    </article>
  `;
}


// 指揮官・ユニオンのペインを同じDOMに保持し、非表示切替だけにする。
// 同じ種類の最新データ・絞り込みが変わったときだけ、そのペインを再描画する。
const recruitmentListSignatures = {commander:null,union:null};
let recruitmentListRequestId = 0;

function getRecruitmentPane(type=currentSearchType) {
  const wanted = type === "union" ? "union" : "commander";
  const select = kind => document.querySelector('#recruitmentList > [data-recruitment-pane="' + kind + '"]');
  const existing = select(wanted);
  if (existing) return existing;
  // キャッシュされた旧HTMLと新しいapp.jsが一時的に組み合わさっても動作する。
  const root = document.getElementById("recruitmentList");
  if (!root) return null;
  for (const kind of ["commander","union"]) {
    if (select(kind)) continue;
    const pane = document.createElement("div");
    pane.dataset.recruitmentPane = kind;
    pane.hidden = kind !== currentSearchType;
    pane.style.display = pane.hidden ? "none" : "contents";
    root.appendChild(pane);
  }
  return select(wanted);
}

function getVisibleRecruitmentCards(pane) {
  return [...(pane?.querySelectorAll(":scope > article.card") || [])]
    .filter(card=>card.dataset.xEmbedSuppressed!=="true");
}

function syncRecruitmentPaneEmpty(pane) {
  if (!pane || pane.hidden) return;
  const type = pane.dataset.recruitmentPane;
  if (recruitmentListSignatures[type] !== null && !getVisibleRecruitmentCards(pane).length) {
    showEmpty(type === "union" ? "現在募集中のユニオンはいません。" : "現在募集中の指揮官はいません。");
  } else {
    $("#emptyState")?.classList.add("hidden");
  }
}

function activateRecruitmentPane(type) {
  const pane = getRecruitmentPane(type);
  if (!pane) return null;
  for (const other of document.querySelectorAll("#recruitmentList > [data-recruitment-pane]")) {
    if (other !== pane) {
      other.hidden = true;
      other.style.display = "none";
    }
  }
  pane.hidden = false;
  pane.style.display = "contents";
  return pane;
}

// ========================================
// 募集一覧
// ========================================

async function loadRecruitments() {
  const requestId = ++recruitmentListRequestId;
  const searchType = currentSearchType;

  const list =
    activateRecruitmentPane(searchType);

  const empty =
    $("#emptyState");


  if (
    !list ||
    !empty
  ) {

    return;

  }


  if (!sb) {

    showMessage(

      "Supabaseの設定がまだです。",

      "error"

    );

    return;

  }


  // 前回のペインを即時表示し、最新データは裏で確認する。
  // 非表示中に期限を迎えた掲載もここで除去する。
  updateCountdowns();
  syncRecruitmentPaneEmpty(list);
  if (list.children.length) renderXEmbeds();


  // カウンターは一覧表示を待たせずバックグラウンド更新
  void Promise.allSettled([
    loadGraduatedCommanderCount(),
    loadTotalRegisteredUnionCount()
  ]);


  // ======================================
  // 指揮官取得
  // ======================================

  const commanderQuery =

    sb
      .from(
        "recruitments"
      )
      .select(
        "id, commander_name, slv, x_url, x_embed_enabled, preview_image_url, force_preview_image, created_at, expires_at"
      )
      .eq(
        "status",
        "open"
      )
      .gt(
        "expires_at",
        new Date()
          .toISOString()
      )
      .order(
        "created_at",
        {
          ascending:
            false
        }
      );


  // ======================================
  // ユニオン取得
  // ======================================

  const unionQuery =

    sb
      .from(
        "union_recruitments"
      )
      .select(
        "id, union_name, union_rank, x_url, x_embed_enabled, preview_image_url, force_preview_image, created_at, expires_at"
      )
      .eq(
        "status",
        "open"
      )
      .gt(
        "expires_at",
        new Date()
          .toISOString()
      )
      .order(
        "created_at",
        {
          ascending:
            false
        }
      );


  const [

    commanderResult,
    unionResult,
    xCollectedCandidates,
    xCollectedUnions

  ] =

    await Promise.all([

      commanderQuery,
      unionQuery,
      loadPublicXListedCandidates(),
      loadPublicXUnionCandidates()

    ]);


  // ======================================
  // エラー
  // ======================================

  if (
    commanderResult.error
  ) {

    showMessage(

      `指揮官読み込みエラー：${commanderResult.error.message}`,

      "error"

    );

    return;

  }


  if (
    unionResult.error
  ) {

    showMessage(

      `ユニオン読み込みエラー：${unionResult.error.message}`,

      "error"

    );

    return;

  }


  const commanders =
    commanderResult.data ||
    [];


  const unions =
    unionResult.data ||
    [];

  // ページ移動中に発生した古い通信結果は反映しない。
  if (requestId !== recruitmentListRequestId) return;

  const nextListSignature = JSON.stringify({
    type: searchType,
    filter: searchType === "commander" ? ($("#slvFilter")?.value || "") : ($("#unionRankFilter")?.value || ""),
    registered: searchType === "commander" ? commanders : unions,
    xCollected: searchType === "commander" ? xCollectedCandidates : xCollectedUnions
  });
  const keepExistingEmbeds =
    recruitmentListSignatures[searchType] === nextListSignature &&
    list.children.length > 0;



  // X収集候補はBOT側の48時間ライフサイクルに加え、
  // 公開RPCと画面側でも48時間以内だけに限定する。
  // TOPのCOMMANDERSとUNIONSはサイト登録中 + X掲載中を合算する。
  // X掲載中の指揮官はMATCHEDには加算しない。
  const topCommanderCount =
    commanders.length +
    xCollectedCandidates.length;


  // ======================================
  // カウンター
  // ======================================

  if (
    $("#commanderCountTop")
  ) {

    $("#commanderCountTop")
      .textContent =
      topCommanderCount;

  }


  setUnionCountData(unions, xCollectedUnions);


  if (
    $("#commanderCount")
  ) {

    $("#commanderCount")
      .textContent =
      commanders.length;

  }





  // ======================================
  // 最終更新
  // ======================================

  if (
    $("#lastUpdated")
  ) {

    $("#lastUpdated")
      .textContent =

      "最終更新：" +

      new Intl.DateTimeFormat(
        "ja-JP",
        {

          month:
            "2-digit",

          day:
            "2-digit",

          hour:
            "2-digit",

          minute:
            "2-digit"

        }
      ).format(
        new Date()
      );

  }


  // データ・絞り込みが変わらなければ、表示済みX iframeをそのまま使う。
  // カウンターは上で更新済み。新着/削除/48時間切れは署名が変わり再描画される。
  if (keepExistingEmbeds) {
    updateCountdowns();
    renderXEmbeds();
    return;
  }

  list.replaceChildren();
  recruitmentListSignatures[searchType] = nextListSignature;

  // ======================================
  // 指揮官一覧
  // ======================================

  if (
    currentSearchType ===
    "commander"
  ) {

    const slvFilter = $("#slvFilter")?.value || "";
    const minSlv = Number(slvFilter);

    // サイト登録・X自動収集で同じSLV範囲を使用する。
    const matchesSlv = item => {
      if (!slvFilter) return true;
      const slv = Number(item.slv);
      const known = Number.isInteger(slv) && slv > 0;
      if (slvFilter === "unknown") return !known;
      if (!known) return false;
      return slv >= minSlv && slv <= (minSlv === 1000 ? 1200 : minSlv + 99);
    };

    const filtered = slvFilter === "unknown"
      ? []
      : commanders.filter(matchesSlv);
    const filteredX = xCollectedCandidates.filter(matchesSlv);


    filtered.sort(

      (a, b) =>

        new Date(
          b.created_at
        )
        -
        new Date(
          a.created_at
        )

    );


    if (
      filtered.length ===
      0
      &&
      filteredX.length ===
      0
    ) {

      showEmpty(
        "現在募集中の指揮官はいません。"
      );

      return;

    }


    list.innerHTML =

      filtered
        .map(
          item => {


            const remaining =
              getRemainingTime(
                item.expires_at
              );


            const postId =
              getXPostId(
                item.x_url
              );

const newBadge =
  isNewRecruitment(
    item.created_at
  )
    ? '<span class="new-badge">NEW</span>'
    : "";

            return `

              <article
                class="card commander-card"
              >

                <div class="card-head card-head-minimal">
<div class="card-head-status">
${newBadge}
<div
                  class="countdown ${remaining.className}"
                  data-expires="${escapeHtml(
                    item.expires_at
                  )}"
                >

                  ${remaining.text}

                </div>
</div>
<div class="type-with-new"><span class="recruitment-type">● 指揮官</span></div>
</div>


                <div class="name">

                  ${escapeHtml(
                    item.commander_name
                  )}

                </div>


                <div class="slv">

                  ${escapeHtml(
                    item.slv
                  )}

                  <small
                    class="slv-label"
                    style="color:#7b8085 !important;-webkit-text-fill-color:#7b8085 !important;text-shadow:none !important;-webkit-text-stroke:0 !important;"
                  >
                    SLV
                  </small>

                </div>


                


                <div class="x-post-area">

                  ${buildRecruitmentPreviewMedia(
                    item.x_url,
                    item.preview_image_url || "",
                    item.x_embed_enabled,
                    item.force_preview_image === true
                  )}


                  <a

                    class="x-btn"

                    href="${escapeHtml(
                      item.x_url
                    )}"

                    target="_blank"

                    rel="noopener noreferrer"

                  >

                    ${escapeHtml(
                      getRecruitmentButtonLabel(
                        item.x_url
                      )
                    )}

                  </a>


                </div>


              </article>

            `;

          }
        )
        .join("");

    // UNION MATCHへ直接登録してくれた指揮官を最優先。
    // X自動収集カードは、その後ろの第2グループとして表示する。
    if (filteredX.length) {
      list.insertAdjacentHTML(
        "beforeend",
        filteredX
          .map(item => buildXCollectedCard(item, "commander"))
          .join("")
      );
    }

  }


  // ======================================
  // ユニオン一覧
  // ======================================

  if (
    currentSearchType ===
    "union"
  ) {

    const selectedRank =

      $("#unionRankFilter")
        ?.value
      ||
      "";


    let filtered =
      [
        ...unions
      ];


    if (
      selectedRank
    ) {

      filtered =
        filtered.filter(
          item =>
            item.union_rank ===
            selectedRank
        );

    }


    filtered.sort(

      (a, b) =>

        new Date(
          b.created_at
        )
        -
        new Date(
          a.created_at
        )

    );


    // Xの募集画像からランクを確定していないため「すべて」のみ。
    const filteredUnionX = selectedRank ? [] : xCollectedUnions;
    if (filtered.length === 0 && filteredUnionX.length === 0) {

      showEmpty(
        "現在募集中のユニオンはいません。"
      );

      return;

    }


    list.innerHTML =

      filtered
        .map(
          item => {


            const remaining =
              getRemainingTime(
                item.expires_at
              );


            const postId =
              getXPostId(
                item.x_url
              );


            const rankClass =
              getUnionRankClass(
                item.union_rank
              );

const newBadge =
  isNewRecruitment(
    item.created_at
  )
    ? '<span class="new-badge">NEW</span>'
    : "";

            
            return `

              <article
                class="card union-card"
              >

                <div class="card-head card-head-minimal">
<div class="card-head-status">
${newBadge}
<div
                  class="countdown ${remaining.className}"
                  data-expires="${escapeHtml(
                    item.expires_at
                  )}"
                >

                  ${remaining.text}

                </div>
</div>
<div class="type-with-new"><span class="recruitment-type">● ユニオン</span></div>
</div>


                <div class="name">

                  ${escapeHtml(
                    item.union_name
                  )}

                </div>


                <div
                  class="union-rank rank-${rankClass}"
                >

                  ${escapeHtml(
                    item.union_rank
                  )}

                </div>


                


                <div class="x-post-area">

                  ${buildRecruitmentPreviewMedia(
                    item.x_url,
                    item.preview_image_url || "",
                    item.x_embed_enabled,
                    item.force_preview_image === true
                  )}


                  <a

                    class="x-btn"

                    href="${escapeHtml(
                      item.x_url
                    )}"

                    target="_blank"

                    rel="noopener noreferrer"

                  >

                    ${escapeHtml(
                      getRecruitmentButtonLabel(
                        item.x_url
                      )
                    )}

                  </a>


                </div>


              </article>

            `;

          }
        )
        .join("");

    // 手動登録カードが第1グループ、X掲載は第2グループ。
    if(filteredUnionX.length) list.insertAdjacentHTML("beforeend",
      filteredUnionX.map(item => buildXCollectedCard(item, "union")).join(""));
  }


  updateCountdowns();
  syncRecruitmentPaneEmpty(list);

  renderXEmbeds();


  if (
    countdownTimer
  ) {

    clearInterval(
      countdownTimer
    );

  }


  countdownTimer =

    setInterval(

      updateCountdowns,

      60000

    );

}


// ========================================
// フィルター
// ========================================

$("#slvFilter")
  ?.addEventListener(
    "change",
    loadRecruitments
  );


$("#unionRankFilter")
  ?.addEventListener(
    "change",
    loadRecruitments
  );


$("#refreshBtn")
  ?.addEventListener(
    "click",
    async () => {
      const type=currentSearchType;
      await loadRecruitments();
      if(type===currentSearchType) retryFailedXCollectedEmbeds({force:true});
    }
  );


// ========================================
// 登録タイプ切り替え
// ========================================

const registrationTypeSelect =
  $("#registrationType");


const commanderFields =
  $("#commanderFields");


const unionFields =
  $("#unionFields");


const unionRecruitModeBtn =
  $("#unionRecruitModeBtn");


const unionRegisterOnlyModeBtn =
  $("#unionRegisterOnlyModeBtn");


const unionUsageNote =
  $("#unionUsageNote");


const recruitmentInputFields =
  $("#recruitmentInputFields");


let unionRegistrationMode =
  "recruit";


function setUnionRegistrationMode(mode) {

  unionRegistrationMode =
    mode === "register-only"
      ? "register-only"
      : "recruit";

  const registerOnly =
    unionRegistrationMode === "register-only";

  unionRecruitModeBtn
    ?.classList
    .toggle("active", !registerOnly);

  unionRegisterOnlyModeBtn
    ?.classList
    .toggle("active", registerOnly);

  unionRecruitModeBtn
    ?.setAttribute("aria-pressed", String(!registerOnly));

  unionRegisterOnlyModeBtn
    ?.setAttribute("aria-pressed", String(registerOnly));

  if (unionUsageNote) {
    unionUsageNote.textContent =
      "メンバーを募集する場合は「募集する」、募集せずにユニオン名だけを登録する場合は「登録のみ」を選択してください。";
  }

  updateRegistrationFields();
}


function updateRegistrationFields() {

  if (
    !registrationTypeSelect
  ) {

    return;

  }


  const isUnion =

    registrationTypeSelect
      .value ===
    "union";


  commanderFields
    ?.classList
    .toggle(

      "hidden",

      isUnion

    );


  unionFields
    ?.classList
    .toggle(

      "hidden",

      !isUnion

    );


  const name =
    $("#name");


  const slv =
    $("#slv");


  const unionName =
    $("#unionName");


  if (name) {

    name.required =
      !isUnion;

  }


  if (slv) {

    slv.required =
      !isUnion;

  }


  if (unionName) {

    unionName.required =
      isUnion;

  }


  const registerOnly =
    isUnion
    &&
    unionRegistrationMode === "register-only";


  recruitmentInputFields
    ?.classList
    .toggle("hidden", registerOnly);


  const xUrl =
    $("#xUrl");

  if (xUrl) {
    xUrl.required =
      !registerOnly;
  }

}


unionRecruitModeBtn
  ?.addEventListener(
    "click",
    () => setUnionRegistrationMode("recruit")
  );


unionRegisterOnlyModeBtn
  ?.addEventListener(
    "click",
    () => setUnionRegistrationMode("register-only")
  );


registrationTypeSelect
  ?.addEventListener(
    "change",
    updateRegistrationFields
  );


updateRegistrationFields();


function showDiscordRepublishV2Banner(info) {

  const form =
    $("#registerForm");

  if (!form) {
    return;
  }

  let banner =
    $("#discordRepublishV2Banner");

  if (!banner) {
    banner = document.createElement("div");
    banner.id = "discordRepublishV2Banner";
    banner.className = "notice";
    form.prepend(banner);
  }

  banner.innerHTML =
    "<strong>🟢 BOTから再掲載｜PASS不要</strong><br>" +
    "BOT経由でUNION MATCHの募集を再掲載してください。<br>" +
    "再掲載後はBOT連携も自動で更新されます。";

  const unionName =
    String(info?.current_union_name || "").trim();

  if (unionName) {
    banner.innerHTML +=
      `<br><small>対象ユニオン：${escapeHtml(unionName)}</small>`;
  }
}


function clearDiscordRepublishV2Mode() {

  discordRepublishV2Mode = false;
  discordRepublishV2TokenHash = "";
  discordRepublishV2Info = null;

  if (registrationTypeSelect) {
    registrationTypeSelect.disabled = false;
  }

  const unionNameInput =
    $("#unionName");

  if (unionNameInput) {
    unionNameInput.disabled = false;
  }

  if (unionRecruitModeBtn) {
    unionRecruitModeBtn.disabled = false;
  }

  if (unionRegisterOnlyModeBtn) {
    unionRegisterOnlyModeBtn.disabled = false;
  }

  $("#discordRepublishV2Banner")
    ?.remove();

  const cleanUrl =
    new URL(window.location.href);

  cleanUrl.hash = "";

  window.history.replaceState(
    {},
    "",
    cleanUrl.toString()
  );
}


async function initializeDiscordManageV1() {
  const rawToken = getDiscordManageV1TokenFromUrl();
  if (!rawToken || !sb) return;

  try {
    const tokenHash = await sha256(rawToken);
    const sessionHash = await sha256(createDiscordManageSessionSeed());

    const { data, error } = await sb.rpc(
      "consume_discord_union_manage_v1",
      { p_token_hash: tokenHash, p_session_hash: sessionHash }
    );
    if (error) throw error;

    const info = Array.isArray(data) ? data[0] : data;
    if (!info?.valid) {
      alert("編集リンクが無効・使用済み、または有効期限が切れています。Discordの /unionmatch から新しいリンクを発行してください。");
      return;
    }

    discordManageV1Mode = true;
    discordManageV1SessionHash = sessionHash;
    loadedManagedRecruitment = info;
    loadedManagePass = "";
    loadedManagePassHash = "";

    const cleanUrl = new URL(window.location.href);
    cleanUrl.hash = "";
    window.history.replaceState({}, "", cleanUrl.toString());

    showPage("manage");
    resetManageImageState();
    resetManageActionMenu();
    renderLoadedManageRecruitment();
  } catch (error) {
    console.error("Discord編集リンク初期化エラー", error);
    alert("編集リンクを確認できませんでした。Discordの /unionmatch からもう一度発行してください。");
  }
}

async function initializeDiscordRepublishV2() {

  const rawToken =
    getDiscordRepublishV2TokenFromUrl();

  if (!rawToken || !sb) {
    return;
  }

  try {
    const tokenHash =
      await sha256(rawToken);

    const { data, error } =
      await sb.rpc(
        "validate_discord_union_republish_v2",
        {
          p_token_hash: tokenHash
        }
      );

    if (error) {
      throw error;
    }

    const info =
      Array.isArray(data)
        ? data[0]
        : data;

    if (!info?.valid) {
      alert(
        "BOTの再掲載リンクが無効か、有効期限が切れています。Discordからもう一度「BOTから再掲載」を押してください。"
      );
      return;
    }

    discordRepublishV2Mode = true;
    discordRepublishV2TokenHash = tokenHash;
    discordRepublishV2Info = info;

    registrationTypeSelect.value = "union";
    registrationTypeSelect.disabled = true;

    setUnionRegistrationMode("recruit");

    const unionNameInput =
      $("#unionName");

    if (unionNameInput) {
      unionNameInput.value =
        info.current_union_name || "";
      unionNameInput.disabled = true;
    }

    const unionRankInput =
      $("#unionRank");

    if (
      unionRankInput
      &&
      info.current_union_rank
    ) {
      unionRankInput.value =
        info.current_union_rank;
    }

    updateRegistrationFields();
    showDiscordRepublishV2Banner(info);
    showPage("register");

  } catch (error) {
    console.error(
      "BOT経由再掲載V2 初期化エラー",
      error
    );

    alert(
      "BOTの再掲載リンクを確認できませんでした。Discordからもう一度「BOTから再掲載」を押してください。"
    );
  }
}


// 登録ガイドからの一度きりの入力引き継ぎ。登録は既存フォームの処理だけを使用する。
let registrationFromGuide = false;
async function importGuideDraft() {
  const raw = sessionStorage.getItem('unionMatchGuideDraft');
  if (!raw) return;
  let draft;
  try { draft = JSON.parse(raw); } catch { sessionStorage.removeItem('unionMatchGuideDraft'); return; }
  if (!draft || !['union','commander'].includes(draft.type) || Date.now()-draft.createdAt>3600000) {
    sessionStorage.removeItem('unionMatchGuideDraft'); return;
  }
  const type = document.getElementById('registrationType');
  if (!type) return;
  type.value = draft.type;
  updateRegistrationFields();
  if (draft.type === 'union') {
    document.getElementById('unionName').value = draft.unionName || '';
    document.getElementById('unionRank').value = draft.rank || 'チャレンジャー';
    setUnionRegistrationMode(draft.mode);
  } else {
    document.getElementById('name').value = draft.name || '';
    document.getElementById('slv').value = draft.slv || '';
  }
  document.getElementById('xUrl').value = draft.url || '';
  if (draft.hasImage) {
    try {
      const db = await new Promise((resolve,reject) => {
        const req = indexedDB.open('um-guide-transfer',1);
        req.onsuccess=()=>resolve(req.result); req.onerror=()=>reject(req.error);
      });
      const file = await new Promise((resolve,reject) => {
        const tx=db.transaction('handoff','readonly');
        const req=tx.objectStore('handoff').get('image');
        req.onsuccess=()=>resolve(req.result); req.onerror=()=>reject(req.error);
      });
      db.close();
      if (!(file instanceof File)) throw new Error('IMAGE_NOT_FOUND');
      const dt=new DataTransfer(); dt.items.add(file);
      document.getElementById('previewImage').files=dt.files;
    } catch(error) {
      console.warn('ガイド画像引き継ぎ失敗',error);
      alert('画像を引き継げませんでした。登録画面で画像を選び直してください。');
      sessionStorage.removeItem('unionMatchGuideDraft');
      return;
    }
  }
  registrationFromGuide=true;
  sessionStorage.removeItem('unionMatchGuideDraft');
  document.getElementById('registerForm')?.requestSubmit();
}
// 既存のフォーム初期化が済んでから実行する。
window.addEventListener('load', () => { void importGuideDraft(); });
function returnToGuideIfNeeded() {
  if (!registrationFromGuide) return false;
  registrationFromGuide=false;
  const type=document.getElementById('registrationType')?.value||'commander';
  const data={type,mode:unionRegistrationMode,name:document.getElementById('name')?.value||'',unionName:document.getElementById('unionName')?.value||'',slv:document.getElementById('slv')?.value||'',rank:document.getElementById('unionRank')?.value||'',url:document.getElementById('xUrl')?.value||'',returnToConfirm:true};
  sessionStorage.setItem('unionMatchGuideReturn',JSON.stringify(data));
  location.href='./guide/';
  return true;
}

// ========================================
// 登録前プレビュー
// ========================================

function clearInitialPreviewImageSelection(showMessage = true) {

  const input =
    $("#previewImage");

  if (input) {
    input.value = "";
  }

  registrationPreviewApproved = false;
  registrationPreviewPreparedFile = null;

  if (registrationPreviewObjectUrl) {
    URL.revokeObjectURL(registrationPreviewObjectUrl);
    registrationPreviewObjectUrl = null;
  }

  $("#previewImageClearBtn")
    ?.classList
    .add("hidden");

  const status =
    $("#previewImageStatus");

  if (status) {
    const url =
      $("#xUrl")?.value.trim() || "";

    if (isBlablaLinkPostUrl(url)) {
      status.textContent =
        "選択画像を取り消しました。確認画面ではBlablaLinkの自動プレビューを取得します。";
    } else {
      status.textContent =
        showMessage
          ? "選択画像を取り消しました。画像なしでも登録できます。"
          : "";
    }
  }
}


function closeRegistrationPreview(keepPreparedFile = false) {

  $("#registrationPreviewModal")
    ?.classList
    .add("hidden");

  if (registrationPreviewObjectUrl) {
    URL.revokeObjectURL(registrationPreviewObjectUrl);
    registrationPreviewObjectUrl = null;
  }

  if (!keepPreparedFile) {
    registrationPreviewPreparedFile = null;
  }
}


async function showRegistrationPreview() {

  const registrationType =
    $("#registrationType")?.value || "commander";

  const registerOnly =
    registrationType === "union"
    &&
    unionRegistrationMode === "register-only";

  const xUrl =
    registerOnly
      ? ""
      : $("#xUrl")?.value.trim() || "";

  if (!registerOnly && !validRecruitmentUrl(xUrl)) {
    alert("募集記事URLを入力してください。\nX・BlablaLink・DiscordなどのURLに対応しています。");
    return false;
  }

  const previewFile =
    registerOnly
      ? null
      : $("#previewImage")?.files?.[0] || null;

  if (!validatePreviewImageFile(previewFile)) {
    return false;
  }

  let name = "";
  let detail = "";
  let cardClass = "commander-card";
  let typeLabel = "● 指揮官";

  if (registrationType === "union") {
    name = $("#unionName")?.value.trim() || "";
    detail = $("#unionRank")?.value || "";
    cardClass = "union-card";
    typeLabel = "● ユニオン";

    if (!name) {
      alert("ユニオン名を入力してください。");
      return false;
    }
  } else {
    name = $("#name")?.value.trim() || "";
    const slv = Number($("#slv")?.value);

    if (!name) {
      alert("指揮官名を入力してください。");
      return false;
    }

    if (!slv || slv < 1 || slv > 1200) {
      alert("SLVは1～1200で入力してください。");
      return false;
    }

    detail = `${slv} <small class="slv-label" style="color:#7b8085 !important;-webkit-text-fill-color:#7b8085 !important;text-shadow:none !important;-webkit-text-stroke:0 !important;">SLV</small>`;
  }

  if (registrationPreviewObjectUrl) {
    URL.revokeObjectURL(registrationPreviewObjectUrl);
    registrationPreviewObjectUrl = null;
  }

  registrationPreviewPreparedFile = null;

  const platform =
    getRecruitmentPlatform(xUrl);

  const previewButton = $("#registerPreviewBtn");
  const originalButtonText =
    previewButton?.textContent || "登録内容を確認する";
  const status = $("#previewImageStatus");

  // 手動画像がある場合は手動画像を優先。
  if (previewFile) {
    if (previewButton) {
      previewButton.disabled = true;
      previewButton.textContent = "画像を自動最適化中...";
    }

    try {
      registrationPreviewPreparedFile =
        await optimizePreviewImageFile(previewFile);

      registrationPreviewObjectUrl =
        URL.createObjectURL(registrationPreviewPreparedFile);

      if (status) {
        status.textContent =
          previewFile === registrationPreviewPreparedFile
            ? `選択画像：${formatFileSize(previewFile.size)}（そのまま使用できます）`
            : `自動最適化：${formatFileSize(previewFile.size)} → ${formatFileSize(registrationPreviewPreparedFile.size)}`;
      }
    } catch (error) {
      console.error("募集画像の自動最適化エラー", error);
      registrationPreviewPreparedFile = null;
      alert(
        "画像を自動最適化できませんでした。\n別のJPG / PNG / WebP画像を選択してください。"
      );
      return false;
    } finally {
      if (previewButton) {
        previewButton.disabled = false;
        previewButton.textContent = originalButtonText;
      }
    }
  }

  // BlablaLink投稿で画像未選択なら、自動キャプチャを試す。
  if (
    !previewFile &&
    platform === "BlablaLink" &&
    isBlablaLinkPostUrl(xUrl)
  ) {
    if (previewButton) {
      previewButton.disabled = true;
      previewButton.textContent = "BlablaLinkプレビュー取得中...";
    }

    if (status) {
      status.textContent = "BlablaLinkの記事を自動取得しています...";
    }

    try {
      const autoPreviewFile =
        await fetchBlablaLinkPreviewFile(xUrl);

      registrationPreviewPreparedFile =
        await optimizePreviewImageFile(autoPreviewFile);

      registrationPreviewObjectUrl =
        URL.createObjectURL(registrationPreviewPreparedFile);

      if (status) {
        status.textContent =
          `BlablaLinkから自動取得しました（${formatFileSize(registrationPreviewPreparedFile.size)}）`;
      }
    } catch (error) {
      console.warn("BlablaLink自動プレビュー取得失敗", error);
      registrationPreviewPreparedFile = null;

      if (registrationPreviewObjectUrl) {
        URL.revokeObjectURL(registrationPreviewObjectUrl);
        registrationPreviewObjectUrl = null;
      }

      // 取得失敗でも登録は止めない。
      if (status) {
        status.textContent =
          "BlablaLinkの自動取得に失敗しました。画像なしでも登録できます。必要なら画像を選択してください。";
      }
    } finally {
      if (previewButton) {
        previewButton.disabled = false;
        previewButton.textContent = originalButtonText;
      }
    }
  }

  if (registerOnly) {
    const host =
      $("#registrationPreviewCard");

    if (!host) {
      return false;
    }

    host.innerHTML = `
      <article class="card union-card">
        <div class="card-head card-head-minimal">
          <div class="card-head-status"><div class="countdown">管理期限 14日後</div></div>
          <div class="type-with-new"><span class="recruitment-type">● ユニオン</span></div>
        </div>
        <div class="name">${escapeHtml(name)}</div>
        <div class="union-rank rank-${escapeHtml(getUnionRankClass(detail))}">${escapeHtml(detail)}</div>
        <div class="registration-only-preview-notice">
          <strong>登録のみ</strong>
          <span>求人広告は掲載されません。</span>
        </div>
      </article>
    `;

    $("#registrationPreviewModal")
      ?.classList
      .remove("hidden");

    return true;
  }


  const mediaHtml =
    buildRecruitmentPreviewMedia(
      xUrl,
      registrationPreviewObjectUrl || "",
      true
    );

  const detailHtml =
    registrationType === "union"
      ? `<div class="union-rank rank-${escapeHtml(getUnionRankClass(detail))}">${escapeHtml(detail)}</div>`
      : `<div class="slv">${detail}</div>`;

  const host =
    $("#registrationPreviewCard");

  if (!host) {
    return false;
  }

  host.innerHTML = `
    <article class="card ${cardClass}">
      <div class="card-head card-head-minimal">
        <div class="card-head-status"><span class="new-badge">NEW</span><div class="countdown">残り14日</div></div>
        <div class="type-with-new"><span class="recruitment-type">${typeLabel}</span></div>
      </div>

      <div class="name">${escapeHtml(name)}</div>
      ${detailHtml}
      ${platform === "X" ? '<div class="date">掲載先：X</div>' : ""}

      <div class="x-post-area">
        ${mediaHtml}

        <a
          class="x-btn"
          href="${escapeHtml(xUrl)}"
          target="_blank"
          rel="noopener noreferrer"
        >
          ${escapeHtml(getRecruitmentButtonLabel(xUrl))}
        </a>
      </div>
    </article>
  `;

  $("#registrationPreviewModal")
    ?.classList
    .remove("hidden");

  if (isXRecruitmentUrl(xUrl)) {
    setTimeout(renderXEmbeds, 0);
  }

  return true;
}


$("#registrationPreviewBack")
  ?.addEventListener("click", () => { closeRegistrationPreview(false); returnToGuideIfNeeded(); });

$("#registrationPreviewClose")
  ?.addEventListener("click", () => { closeRegistrationPreview(false); returnToGuideIfNeeded(); });

$("#registrationPreviewModal")
  ?.addEventListener(
    "click",
    event => {
      if (event.target?.id === "registrationPreviewModal") {
        closeRegistrationPreview(false);
      }
    }
  );

$("#registrationPreviewConfirm")
  ?.addEventListener(
    "click",
    () => {
      registrationPreviewApproved = true;
      closeRegistrationPreview(true);
      $("#registerForm")?.requestSubmit();
    }
  );


$("#xUrl")
  ?.addEventListener(
    "input",
    () => {
      registrationPreviewApproved = false;
      registrationPreviewPreparedFile = null;

      if (registrationPreviewObjectUrl) {
        URL.revokeObjectURL(registrationPreviewObjectUrl);
        registrationPreviewObjectUrl = null;
      }

      const status = $("#previewImageStatus");
      const selectedFile = $("#previewImage")?.files?.[0] || null;

      if (status && !selectedFile) {
        const url = $("#xUrl")?.value.trim() || "";
        status.textContent =
          isBlablaLinkPostUrl(url)
            ? "BlablaLink投稿は確認画面で自動プレビューを取得します。画像は任意です。"
            : "";
      }
    }
  );


$("#previewImage")
  ?.addEventListener(
    "change",
    event => {
      registrationPreviewApproved = false;
      registrationPreviewPreparedFile = null;

      if (registrationPreviewObjectUrl) {
        URL.revokeObjectURL(registrationPreviewObjectUrl);
        registrationPreviewObjectUrl = null;
      }

      const file = event.target?.files?.[0] || null;
      const status = $("#previewImageStatus");

      if (!file) {
        $("#previewImageClearBtn")
          ?.classList
          .add("hidden");

        if (status) {
          status.textContent = "";
        }
        return;
      }

      if (!validatePreviewImageFile(file)) {
        event.target.value = "";

        $("#previewImageClearBtn")
          ?.classList
          .add("hidden");

        if (status) {
          status.textContent = "";
        }
        return;
      }

      $("#previewImageClearBtn")
        ?.classList
        .remove("hidden");

      if (status) {
        status.textContent =
          `選択画像：${formatFileSize(file.size)} / 20MBまで（確認時に自動最適化）`;
      }
    }
  );


$("#previewImageClearBtn")
  ?.addEventListener(
    "click",
    () => {
      clearInitialPreviewImageSelection(true);
    }
  );


// 登録結果を開いたとき、カードのスクロール位置だけを初期化する。
function resetRegistrationResultScroll() {
  const modal = $("#resultModal");
  if (!modal || modal.classList.contains("hidden")) return;
  const card = modal.querySelector(".modal-card");
  if (card) card.scrollTop = 0;
}

// ========================================
// 登録結果表示
// ========================================

function showRegistrationResult(
  pass,
  result,
  registerOnly = false,
  isUnion = false
) {


  const registrationResultTitle =
    $("#registrationResultTitle");

  if (registrationResultTitle) {
    registrationResultTitle.textContent =
      "登録完了";
  }

  const passBox =
    $("#passValue")
      ?.closest(".pass-box");

  if (passBox) {
    passBox.style.display = "";
  }

  $("#registrationPassWarning")
    ?.classList
    .remove("hidden");


  if (
    $("#passValue")
  ) {

    $("#passValue")
      .textContent =
      pass;

  }


  if (
    $("#resultExpiry")
  ) {

    $("#resultExpiry")
      .textContent =

      formatDate(
        result.expires_at
      );

  }


  const resultId =
    $("#resultId");


  if (resultId) {

    const row =
      resultId.closest(
        ".result-row"
      );


    if (row) {

      row.style.display =
        "none";

    }

  }


  const resultModeNote =
    $("#registrationResultModeNote");

  const resultExpiryLabel =
    $("#resultExpiryLabel");

  const registrationShareChoice =
    $("#registrationShareChoice");

  const registrationPassWarningTitle =
    $("#registrationPassWarningTitle");

  const registrationPassWarningText =
    $("#registrationPassWarningText");

  if (registrationPassWarningTitle) {
    registrationPassWarningTitle.textContent =
      "発行された8文字のPASSは必ず保存してください。";
  }

  if (registrationPassWarningText) {
    registrationPassWarningText.textContent = isUnion
      ? "PASSは登録情報の変更・削除、募集状況の切り替え、掲載期限（14日）の延長、Discord BOTとの連携、Webプッシュ通知の14日間の掲載期限通知の設定に必要です。"
      : "PASSは登録情報の変更・削除に必要です。指揮官の掲載期限は14日間で、延長できません。";
  }

  if (resultModeNote) {
    resultModeNote.textContent =
      registerOnly
        ? "登録のみで保存しました。求人広告は掲載されません。"
        : "";

    resultModeNote.classList.toggle(
      "hidden",
      !registerOnly
    );
  }

  if (resultExpiryLabel) {
    resultExpiryLabel.textContent =
      registerOnly
        ? "管理期限"
        : "掲載期限";
  }

  registrationShareChoice
    ?.classList
    .toggle("hidden", registerOnly);


  const resultModal = $("#resultModal");
  resultModal?.classList.remove("hidden");
  resetRegistrationResultScroll();

}


function showDiscordRepublishV2Result(result, registerOnly = false) {

  // BOT経由の再掲載には新規登録案内を出さない。

  const registrationResultTitle =
    $("#registrationResultTitle");

  if (registrationResultTitle) {
    registrationResultTitle.textContent =
      registerOnly
        ? "更新完了"
        : "再掲載完了";
  }

  const passBox =
    $("#passValue")
      ?.closest(".pass-box");

  if (passBox) {
    passBox.style.display = "none";
  }

  $("#registrationPassWarning")
    ?.classList
    .add("hidden");

  const resultModeNote =
    $("#registrationResultModeNote");

  if (resultModeNote) {
    resultModeNote.textContent =
      registerOnly
        ? "登録のみで更新しました。BOT連携は維持されています。"
        : "BOT連携も自動で最新の募集へ更新されました。";
    resultModeNote.classList.remove("hidden");
  }

  const resultExpiryLabel =
    $("#resultExpiryLabel");

  if (resultExpiryLabel) {
    resultExpiryLabel.textContent =
      registerOnly
        ? "管理期限"
        : "掲載期限";
  }

  if ($("#resultExpiry")) {
    $("#resultExpiry").textContent =
      formatDate(
        registerOnly
          ? result?.member_expires_at
          : (result?.expires_at || result?.member_expires_at)
      );
  }

  $("#registrationShareChoice")
    ?.classList
    .toggle("hidden", registerOnly);

  const resultModal = $("#resultModal");
  resultModal?.classList.remove("hidden");
  resetRegistrationResultScroll();
}

// ========================================
// 募集登録
// ========================================

$("#registerForm")
  ?.addEventListener(
    "submit",
    async event => {


      event.preventDefault();


      if (!registrationPreviewApproved) {

        await showRegistrationPreview();
        return;

      }

      registrationPreviewApproved = false;


      if (!sb) {

        alert(
          "Supabaseの設定がまだです。"
        );

        return;

      }


      const registrationType =

        $("#registrationType")
          ?.value
        ||
        "commander";


      const registerOnly =
        registrationType === "union"
        &&
        unionRegistrationMode === "register-only";


      const xUrl =

        registerOnly
          ? ""
          : $("#xUrl")
              ?.value
              .trim();


      const originalPreviewFile =
        registerOnly
          ? null
          : $("#previewImage")
              ?.files?.[0]
            ||
            null;

      const previewFile =
        registrationPreviewPreparedFile || originalPreviewFile;


      if (!validatePreviewImageFile(originalPreviewFile)) {
        return;
      }


      if (
        !registerOnly
        &&
        !validRecruitmentUrl(
          xUrl
        )
      ) {

        alert(
          "募集記事URLを入力してください。\nX・BlablaLink・DiscordなどのURLに対応しています。"
        );

        return;

      }


      // ======================================
      // ユニオン登録
      // ======================================

      if (
        registrationType ===
        "union"
      ) {


        const unionName =

          $("#unionName")
            ?.value
            .trim();


        const unionRank =

          $("#unionRank")
            ?.value;


        if (!unionName) {

          alert(
            "ユニオン名を入力してください。"
          );

          return;

        }


        if (discordRepublishV2Mode) {

          const discordRpcName =
            registerOnly
              ? "set_union_registration_only_from_discord_v2"
              : "republish_union_from_discord_v2";

          const discordRpcParams =
            registerOnly
              ? {
                  p_token_hash: discordRepublishV2TokenHash,
                  p_union_rank: unionRank
                }
              : {
                  p_token_hash: discordRepublishV2TokenHash,
                  p_union_rank: unionRank,
                  p_x_url: xUrl
                };

          const { data, error } =
            await sb.rpc(
              discordRpcName,
              discordRpcParams
            );

          if (error) {
            console.error(
              "BOT経由再掲載V2 エラー",
              error
            );

            const errorText =
              getErrorText(error);

            if (
              errorText.includes("DISCORD_REPUBLISH_TOKEN_INVALID")
              || errorText.includes("DISCORD_REPUBLISH_MEMBERSHIP_NOT_FOUND")
            ) {
              alert(
                "BOTの再掲載リンクが無効か、有効期限が切れています。Discordからもう一度「BOTから再掲載」を押してください。"
              );
            } else if (
              errorText.includes("INVALID_RECRUITMENT_URL")
              || errorText.includes("INVALID_X_POST_URL")
            ) {
              alert(
                "募集記事URLが正しくありません。http:// または https:// から始まるURLを入力してください。"
              );
            } else if (
              errorText.includes("INVALID_UNION_RANK")
            ) {
              alert(
                "ユニオンランクが正しくありません。"
              );
            } else {
              alert(
                registerOnly
                  ? "BOT経由の登録のみ更新に失敗しました。もう一度お試しください。"
                  : "BOT経由の再掲載に失敗しました。もう一度お試しください。"
              );
            }

            return;
          }

          const result =
            Array.isArray(data)
              ? data[0]
              : data;

          if (!registerOnly && previewFile && result?.id) {
            try {
              await uploadDiscordRepublishV2PreviewImage(
                result.id,
                discordRepublishV2TokenHash,
                previewFile
              );
            } catch (previewError) {
              console.error(
                "BOT経由再掲載V2 画像アップロードエラー",
                previewError
              );
              alert(
                "再掲載は完了しましたが、画像の登録だけ失敗しました。\n募集自体とBOT連携は正常に更新されています。"
              );
            }
          }

          lastRegisteredRecruitment =
            registerOnly
              ? null
              : {
                  type: "union",
                  name: unionName,
                  rank: unionRank,
                  xUrl
                };

          showDiscordRepublishV2Result(
            result,
            registerOnly
          );
          clearDiscordRepublishV2Mode();

          await loadRecruitments();
          returnToVideoTop();
          return;
        }

        for (

          let attempt = 0;

          attempt < 5;

          attempt++

        ) {


          const pass =
            generatePass();


          const passHash =
            await sha256(
              pass
            );


          const unionRpcName =
            registerOnly
              ? "create_union_registration_only"
              : "create_union_member_recruitment_url";

          const unionRpcParams =
            registerOnly
              ? {
                  p_union_name:
                    unionName,

                  p_union_rank:
                    unionRank,

                  p_pass_hash:
                    passHash
                }
              : {
                  p_union_name:
                    unionName,

                  p_union_rank:
                    unionRank,

                  p_x_url:
                    xUrl,

                  p_pass_hash:
                    passHash
                };

          const {
            data,
            error
          } =

            await sb.rpc(
              unionRpcName,
              unionRpcParams
            );


          if (error) {


            const errorText =
              getErrorText(
                error
              );


            if (
              registerOnly
              &&
              (
                errorText.includes(
                  "create_union_registration_only"
                )
                ||
                errorText.includes(
                  "PGRST202"
                )
                ||
                errorText.includes(
                  "Could not find the function"
                )
              )
            ) {

              alert(
                "「登録のみ」用のSupabase SQLがまだ反映されていません。\n付属の supabase_union_membership_v51.sql をSQL EditorでRunしてください。"
              );

              return;

            }


            if (
              errorText.includes(
                "UNION_ALREADY_REGISTERED"
              )
              ||
              errorText.includes(
                "UNION_NAME_DUPLICATE"
              )
            ) {

              alert(
                "このユニオンは現在登録中です。\n既存のPASSから「利用確認・編集」で募集の開始／停止を切り替えてください。"
              );

              return;

            }


            if (
              errorText.includes(
                "INVALID_RECRUITMENT_URL"
              )
              ||
              errorText.includes(
                "INVALID_X_POST_URL"
              )
            ) {

              alert(
                "募集記事URLが正しくありません。http:// または https:// から始まるURLを入力してください。"
              );

              return;

            }


            if (
              errorText.includes(
                "PASS_DUPLICATE"
              )
            ) {

              continue;

            }


            console.error(
              "ユニオン登録エラー",
              error
            );


            alert(
              `登録に失敗しました：${error.message}`
            );


            return;

          }


          const result =

            Array.isArray(
              data
            )
              ? data[0]
              : data;


          if (!registerOnly && previewFile && result?.id) {
            try {
              await uploadRecruitmentPreviewImage(
                "union",
                result.id,
                passHash,
                previewFile
              );
            } catch (previewError) {
              console.error("募集画像アップロードエラー", previewError);
              alert("募集登録は完了しましたが、画像の登録だけ失敗しました。\n募集自体は正常に掲載されています。");
            }
          }


          // ==================================
          // Xシェア用
          // ==================================

          lastRegisteredRecruitment =
            registerOnly
              ? null
              : {

                  type:
                    "union",

                  name:
                    unionName,

                  rank:
                    unionRank,

                  xUrl

                };


          showRegistrationResult(
            pass,
            result,
            registerOnly,
            true
          );

          // 登録完了後は、PASSモーダルを表示したまま
          // 背景をTOPページへ戻す。
          await loadRecruitments();
          returnToVideoTop();


          event.target.reset();
          clearInitialPreviewImageSelection(false);

          setUnionRegistrationMode("recruit");
          updateRegistrationFields();


          return;

        }


        alert(
          "PASSの発行に失敗しました。もう一度登録してください。"
        );


        return;

      }


      // ======================================
      // 指揮官登録
      // ======================================

      const name =

        $("#name")
          ?.value
          .trim();


      const slv =

        Number(
          $("#slv")
            ?.value
        );


      if (!name) {

        alert(
          "指揮官名を入力してください。"
        );

        return;

      }


      if (
        !slv ||
        slv < 1 ||
        slv > 1200
      ) {

        alert(
          "SLVは1～1200で入力してください。"
        );

        return;

      }


      for (

        let attempt = 0;

        attempt < 5;

        attempt++

      ) {


        const pass =
          generatePass();


        const passHash =
          await sha256(
            pass
          );


        const {
          data,
          error
        } =

          await sb.rpc(

            "create_recruitment_url",

            {

              p_commander_name:
                name,

              p_slv:
                slv,

              p_x_url:
                xUrl,

              p_pass_hash:
                passHash

            }

          );


        if (error) {


          const errorText =
            getErrorText(
              error
            );


          if (
            errorText.includes(
              "COMMANDER_NAME_DUPLICATE"
            )
          ) {

            alert(
              "同じ指揮官名ですでに募集中です。"
            );

            return;

          }


          if (
            errorText.includes(
              "INVALID_RECRUITMENT_URL"
            )
            ||
            errorText.includes(
              "INVALID_X_POST_URL"
            )
          ) {

            alert(
              "募集記事URLが正しくありません。http:// または https:// から始まるURLを入力してください。"
            );

            return;

          }


          if (
            errorText.includes(
              "PASS_DUPLICATE"
            )
          ) {

            continue;

          }


          console.error(
            "指揮官登録エラー",
            error
          );


          alert(
            `登録に失敗しました：${error.message}`
          );


          return;

        }


        const result =

          Array.isArray(
            data
          )
            ? data[0]
            : data;


        if (previewFile && result?.id) {
          try {
            await uploadRecruitmentPreviewImage(
              "commander",
              result.id,
              passHash,
              previewFile
            );
          } catch (previewError) {
            console.error("募集画像アップロードエラー", previewError);
            alert("募集登録は完了しましたが、画像の登録だけ失敗しました。\n募集自体は正常に掲載されています。");
          }
        }


        // ==================================
        // Xシェア用
        // ==================================

        lastRegisteredRecruitment = {

          type:
            "commander",

          name,

          slv,

          xUrl

        };


        showRegistrationResult(
          pass,
          result
        );

        // 登録完了後は、PASSモーダルを表示したまま
        // 背景をTOPページへ戻す。
        await loadRecruitments();
        returnToVideoTop();


        event.target.reset();
        clearInitialPreviewImageSelection(false);


        updateRegistrationFields();


        return;

      }


      alert(
        "PASSの発行に失敗しました。もう一度登録してください。"
      );

    }
  );


// ========================================
// PASSコピー
// ========================================

$("#copyPass")
  ?.addEventListener(
    "click",
    async () => {


      const pass =

        $("#passValue")
          ?.textContent
        ||
        "";


      try {


        await navigator
          .clipboard
          .writeText(
            pass
          );

        const button =
          $("#copyPass");


        if (button) {


          button.textContent =
            "コピーしました";


          setTimeout(
            () => {

              button.textContent =
                "PASSをコピー";

            },
            1500
          );

        }


      } catch (error) {


        console.error(
          "PASSコピーエラー",
          error
        );


        alert(
          "PASSをコピーできませんでした。手動で保存してください。"
        );

      }

    }
  );


// ========================================
// 登録完了モーダル
// ========================================

function closeModal() {

  $("#resultModal")
    ?.classList
    .add(
      "hidden"
    );

}


// ×ボタン

$("#modalClose")
  ?.addEventListener(
    "click",
    closeModal
  );


// ========================================
// シェアしないで完了
//
// ★一覧へ戻る
// ★登録フォームを閉じる
// ========================================

$("#resultDone")
  ?.addEventListener(
    "click",
    () => {


      closeModal();


      showPage(
        "list"
      );


    }
  );


// ========================================
// Xで募集をシェア
// ========================================

$("#shareXBtn")
  ?.addEventListener(
    "click",
    async () => {


      if (
        !lastRegisteredRecruitment
      ) {

        alert(
          "登録情報を取得できませんでした。\n募集一覧から登録内容をご確認ください。"
        );

        return;

      }


      // ======================================
      // ボタン操作直後に
      // X用タブを確保
      // ======================================

      const shareWindow =

        window.open(
          "about:blank",
          "_blank"
        );


      // ======================================
      // X文章
      // ======================================

      const shareText =

        buildXShareText(

          lastRegisteredRecruitment

        );


      const shareUrl =

        "https://twitter.com/intent/tweet?text="

        +

        encodeURIComponent(
          shareText
        );


      // ======================================
      // X投稿画面
      // ======================================

      if (
        shareWindow
      ) {


        shareWindow.opener =
          null;


        shareWindow.location.href =
          shareUrl;


      } else {


        window.location.href =
          shareUrl;

      }


      // ======================================
      // 元のアプリ側
      // 登録画面を閉じて一覧へ
      // ======================================

      closeModal();


      showPage(
        "list"
      );

    }
  );


// ========================================
// PASSで募集を再編集・再延長・締切
// ========================================

function resetManageImageState() {

  manageEditPreparedFile = null;

  if (manageEditObjectUrl) {
    URL.revokeObjectURL(manageEditObjectUrl);
    manageEditObjectUrl = null;
  }

  const fileInput =
    $("#manageEditImage");

  if (fileInput) {
    fileInput.value = "";
  }

  const status =
    $("#manageEditImageStatus");

  if (status) {
    status.textContent =
      "未選択なら現在の画像をそのまま使用します。20MBまで。選択画像は自動で最適化されます。";
  }

  $("#manageEditSelectedImageBox")
    ?.classList
    .add("hidden");

  const selectedPreview =
    $("#manageEditSelectedImage");

  if (selectedPreview) {
    selectedPreview.removeAttribute("src");
  }

  const removeCheckbox =
    $("#manageRemoveImage");

  if (removeCheckbox) {
    removeCheckbox.checked = false;
  }
}


function resetManageActionMenu() {

  $("#managePrimaryActions")
    ?.classList
    .remove("hidden");

  $("#manageEditActionChoices")
    ?.classList
    .add("hidden");
}


function showManageEditActionChoices() {

  if (!loadedManagedRecruitment) {
    alert("先にPASSから募集内容を呼び出してください。");
    return;
  }

  $("#managePrimaryActions")
    ?.classList
    .add("hidden");

  $("#manageEditActionChoices")
    ?.classList
    .remove("hidden");
}


function clearLoadedManageRecruitment() {
  webPushManageMode = false;
  manageMembershipRenewalConfirmed = false;

  loadedManagedRecruitment = null;
  loadedManagePass = "";
  loadedManagePassHash = "";

  resetManageImageState();
  resetManageActionMenu();

  $("#managePage")
    ?.classList
    .remove("manage-loaded-mode");

  $("#manageLoadedPanel")
    ?.classList
    .add("hidden");

  $("#manageEditPanel")
    ?.classList
    .add("hidden");
}


function getManagedRecruitmentStatus(item) {

  if (!item) {
    return "--";
  }

  if (item.type === "union") {

    const recruitmentExpiry =
      new Date(item.expires_at).getTime();

    if (
      item.status === "open"
      &&
      item.recruitment_id
      &&
      Number.isFinite(recruitmentExpiry)
      &&
      recruitmentExpiry > Date.now()
    ) {
      return "募集中";
    }

    return "登録のみ";
  }

  const expiresTime =
    new Date(item.expires_at).getTime();

  if (item.status !== "open") {
    return "締切済み";
  }

  if (
    Number.isFinite(expiresTime)
    &&
    expiresTime <= Date.now()
  ) {
    return "期限切れ";
  }

  return "募集中";
}


function applyManageActionButtonState(button) {
  if (!button) return;
  // The guide-style button appearance is owned by style.css.
  // Remove obsolete inline colors/gradients that overrode that stylesheet.
  for (const property of ["border-color", "color", "background", "box-shadow"]) {
    button.style.removeProperty(property);
  }
}


function renderLoadedManageRecruitment() {

  const item =
    loadedManagedRecruitment;

  if (!item) {
    $("#manageLoadedPanel")
      ?.classList
      .add("hidden");

    $("#managePage")
      ?.classList
      .remove("manage-loaded-mode");
    return;
  }

  const isUnion =
    item.type === "union";

  const isUnionRecruiting =
    isUnion
    &&
    getManagedRecruitmentStatus(item) === "募集中";

  const name =
    String(item.name || "");

  const detail =
    isUnion
      ? String(item.union_rank || "")
      : `SLV ${Number(item.slv || 0)}`;

  if ($("#manageLoadedEyebrow")) {
    $("#manageLoadedEyebrow").textContent =
      isUnion
        ? "UNION MEMBERSHIP"
        : "CURRENT RECRUITMENT";
  }

  if ($("#manageCurrentName")) {
    $("#manageCurrentName").textContent =
      `${isUnion ? "🏢" : "👤"} ${name}`;
  }

  if ($("#manageCurrentDetail")) {
    $("#manageCurrentDetail").textContent = detail;
  }

  if ($("#manageNameLabel")) $("#manageNameLabel").textContent = isUnion ? "ユニオン名" : "指揮官名";
  if ($("#manageDetailLabel")) $("#manageDetailLabel").textContent = isUnion ? "ユニオンランク" : "シンクロレベル";
  if ($("#manageCurrentExpiryLabel")) {
    $("#manageCurrentExpiryLabel").textContent = isUnion ? "次回利用確認期限" : "現在の期限";
  }
  if ($("#manageCurrentExpiry")) {
    const expiry = isUnion ? (item.member_expires_at || item.expires_at) : item.expires_at;
    $("#manageCurrentExpiry").textContent = expiry ? formatManageExpiryJst(expiry) : "--";
  }

  if ($("#manageCurrentStatus")) {
    $("#manageCurrentStatus").textContent =
      getManagedRecruitmentStatus(item);
  }

  const membershipNotice =
    $("#manageMembershipConfirmedNotice");

  if (membershipNotice) {
    if (isUnion) {
      const nextDate =
        item.member_expires_at
          ? formatManageExpiryJst(item.member_expires_at)
          : "未取得";

      // PASS認証・端末認証に続く期限更新が成功した場合だけ完了を表示する。
      const confirmed = Boolean(manageMembershipRenewalConfirmed);
      membershipNotice.innerHTML =
        `<span class="um-confirm-title">${confirmed ? "利用確認が完了しました" : "利用確認は完了していません"}</span>`
        + `<span class="um-confirm-note">${confirmed ? "登録内容に変更がなければ、そのままお戻りいただけます。" : "期限は更新されていません。PASSで管理するか、再度お試しください。"}</span>`;
      membershipNotice.classList.remove("hidden");
    } else {
      membershipNotice.classList.add("hidden");
      membershipNotice.textContent = "";
    }
  }

  const memberExpiryBox =
    $("#manageMembershipExpiryBox");

  if (memberExpiryBox) {
    memberExpiryBox.classList.toggle(
      "hidden",
      !isUnion || !isUnionRecruiting
    );
  }

  if ($("#manageMembershipExpiry")) {
    $("#manageMembershipExpiry").textContent =
      item.member_expires_at
        ? formatManageExpiryJst(item.member_expires_at)
        : "--";
  }

  const urlWrap =
    $("#manageCurrentUrl")
      ?.closest(".manage-current-url");

  const urlLink =
    $("#manageCurrentUrl");

  if (urlWrap) {
    urlWrap.classList.toggle(
      "hidden",
      isUnion && !isUnionRecruiting
    );
  }

  if (urlLink) {
    urlLink.textContent = item.x_url || "--";

    if (item.x_url) {
      urlLink.href = item.x_url;
    } else {
      urlLink.removeAttribute("href");
    }
  }

  const imageBox =
    $("#manageCurrentImageBox");

  const image =
    $("#manageCurrentImage");

  if (isUnionRecruiting || !isUnion) {
    if (
      item.preview_image_url
      && imageBox
      && image
    ) {
      image.src = item.preview_image_url;
      imageBox.classList.remove("hidden");
    } else {
      imageBox?.classList.add("hidden");
      image?.removeAttribute("src");
    }
  } else {
    imageBox?.classList.add("hidden");
    image?.removeAttribute("src");
  }

  const editButton =
    $("#openManageActionBtn");

  if (editButton) {
    editButton.textContent =
      isUnion && !isUnionRecruiting
        ? "募集を開始"
        : "✏️ 編集";

    applyManageActionButtonState(
      editButton
    );

    editButton.classList.toggle("hidden", !isUnion);
  }

  const closeButton =
    $("#closeLoadedRecruitmentBtn");

  if (closeButton) {
    closeButton.textContent =
      isUnion
        ? "募集を終了して登録のみの状態に戻す"
        : "募集を締め切る";

    closeButton.classList.toggle(
      "hidden",
      isUnion && !isUnionRecruiting
    );

    let closeButtonNote =
      document.getElementById(
        "closeLoadedRecruitmentNote"
      );

    if (isUnion) {
      if (!closeButtonNote) {
        closeButtonNote =
          document.createElement("div");

        closeButtonNote.id =
          "closeLoadedRecruitmentNote";

        closeButton.insertAdjacentElement(
          "afterend",
          closeButtonNote
        );
      }

      closeButtonNote.innerHTML =
        "<strong>現在の募集掲載だけを終了します。UNION MATCHへの登録情報は残ります。</strong><br>ユニオンリストよりご確認できます。";

      closeButtonNote.classList.toggle(
        "hidden",
        !isUnionRecruiting
      );
    } else {
      closeButtonNote
        ?.classList
        .add("hidden");
    }

    applyManageActionButtonState(
      closeButton
    );
  }

  const deleteMembershipButton =
    $("#deleteUnionMembershipBtn");

  if (deleteMembershipButton) {
    deleteMembershipButton.textContent =
      "UNION MATCHから登録を削除";
    deleteMembershipButton.classList.toggle(
      "hidden",
      !isUnion
    );
  }

  // 手動の14日更新は表示しない。
  // ユニオンPASSを呼び出した時点で既存RPCが14日利用確認を行う。
  $("#renewUnchangedBtn")
    ?.classList
    .add("hidden");

  $("#manageEditActionChoices")
    ?.classList
    .add("hidden");

  $("#managePrimaryActions")
    ?.classList
    .remove("hidden");

  $("#managePage")
    ?.classList
    .add("manage-loaded-mode");

  $("#manageLoadedPanel")
    ?.classList
    .remove("hidden");
}


function populateManageEditForm() {

  const item =
    loadedManagedRecruitment;

  if (!item) {
    return;
  }

  resetManageImageState();

  const isUnion =
    item.type === "union";

  const isUnionRecruiting =
    isUnion
    &&
    getManagedRecruitmentStatus(item) === "募集中";

  if ($("#manageEditTitle")) {
    $("#manageEditTitle").textContent =
      isUnion && !isUnionRecruiting
        ? "求人広告を掲載"
        : "募集内容を編集";
  }

  if ($("#manageEditNameLabel")) {
    $("#manageEditNameLabel").textContent =
      isUnion
        ? "ユニオン名"
        : "指揮官名";
  }

  if ($("#manageEditName")) {
    $("#manageEditName").textContent =
      item.name || "--";
  }

  $("#manageCommanderEditFields")
    ?.classList
    .toggle("hidden", isUnion);

  $("#manageUnionEditFields")
    ?.classList
    .toggle("hidden", !isUnion);

  if (!isUnion && $("#manageEditSlv")) {
    $("#manageEditSlv").value =
      String(item.slv || "");
  }

  if (isUnion && $("#manageEditUnionRank")) {
    $("#manageEditUnionRank").value =
      item.union_rank || "プラチナ";
  }

  if ($("#manageEditUrl")) {
    $("#manageEditUrl").value =
      item.x_url || "";
  }

  $("#manageEditPanel")
    ?.classList
    .remove("hidden");

  setTimeout(() => {
    $("#manageEditPanel")
      ?.scrollIntoView({
        behavior: "smooth",
        block: "start"
      });
  }, 50);
}


function normalizeManagePass() {

  return (
    $("#closePass")
      ?.value
      .trim()
      .toUpperCase()
    ||
    ""
  );
}


async function loadRecruitmentForManage() {
  webPushManageMode = false;

  if (!sb) {
    alert("Supabaseの設定がまだです。");
    return;
  }

  const pass =
    normalizeManagePass();

  if (pass.length !== 8) {
    alert("登録時に発行された8文字PASSを入力してください。");
    return;
  }

  const passHash =
    await sha256(pass);

  const button =
    $("#loadManageRecruitmentBtn");

  const originalText =
    button?.textContent || "🔑 登録内容を呼び出す";

  if (button) {
    button.disabled = true;
    button.textContent = "登録内容を確認中...";
  }

  try {

    // --------------------------------------
    // まずユニオン会員PASSを確認。
    // 正しいPASSなら、この呼び出し自体が14日利用確認になる。
    // --------------------------------------
    const membershipResult =
      await sb.rpc(
        "confirm_union_membership_by_pass",
        {
          p_pass_hash:
            passHash
        }
      );

    if (membershipResult.error) {

      const membershipErrorText =
        getErrorText(
          membershipResult.error
        );

      if (
        membershipErrorText.includes(
          "confirm_union_membership_by_pass"
        )
        ||
        membershipErrorText.includes(
          "PGRST202"
        )
        ||
        membershipErrorText.includes(
          "Could not find the function"
        )
      ) {
        alert(
          "ユニオン会員管理SQLがまだ反映されていません。\n付属の supabase_union_membership_v51.sql を先にRunしてください。"
        );
        return;
      }

      console.error(
        "ユニオン会員PASS確認エラー",
        membershipResult.error
      );
    }

    const membershipData =
      Array.isArray(
        membershipResult.data
      )
        ? membershipResult.data[0]
        : membershipResult.data;

    if (membershipData) {
      manageMembershipRenewalConfirmed = true;

      loadedManagedRecruitment =
        membershipData;

      loadedManagePass =
        pass;

      loadedManagePassHash =
        passHash;

      $("#manageEditPanel")
        ?.classList
        .add("hidden");

      resetManageImageState();
      resetManageActionMenu();
      renderLoadedManageRecruitment();

      await loadTotalRegisteredUnionCount();

      setTimeout(() => {
        $("#manageLoadedPanel")
          ?.scrollIntoView({
            behavior: "smooth",
            block: "start"
          });
      }, 50);

      return;
    }


    // --------------------------------------
    // ユニオン会員でなければ、従来の指揮官募集PASSを確認。
    // 指揮官側の既存仕様は変更しない。
    // --------------------------------------
    const {
      data,
      error
    } =
      await sb.rpc(
        "get_recruitment_by_pass_for_reregister",
        {
          p_pass_hash:
            passHash
        }
      );

    if (error) {
      console.error(
        "PASS募集取得エラー",
        error
      );

      const errorText =
        getErrorText(error);

      if (
        errorText.includes(
          "Could not find the function"
        )
        ||
        errorText.includes(
          "PGRST202"
        )
      ) {
        alert(
          "PASS再編集機能のSQLがまだ反映されていません。"
        );
        return;
      }

      alert(
        "登録内容を読み込めませんでした。"
      );
      return;
    }

    const fallbackData =
      Array.isArray(data)
        ? data[0]
        : data;

    if (!fallbackData) {
      clearLoadedManageRecruitment();
      alert(
        "PASSが正しくないか、ユニオン会員の利用確認期限が切れています。\n期限切れのユニオンは会員解除済みのため、再利用する場合は新規登録してください。"
      );
      return;
    }

    // 新ルールではユニオンは必ず会員台帳経由。
    // 旧募集PASSだけが残っているユニオンを復活させない。
    if (
      String(
        fallbackData.type || ""
      ) === "union"
    ) {
      clearLoadedManageRecruitment();
      alert(
        "このユニオンは現在の会員台帳にありません。\n再利用する場合はユニオンを新規登録してください。"
      );
      return;
    }

    loadedManagedRecruitment =
      fallbackData;

    loadedManagePass =
      pass;

    loadedManagePassHash =
      passHash;

    $("#manageEditPanel")
      ?.classList
      .add("hidden");

    resetManageImageState();
    resetManageActionMenu();
    renderLoadedManageRecruitment();

    setTimeout(() => {
      $("#manageLoadedPanel")
        ?.scrollIntoView({
          behavior: "smooth",
          block: "start"
        });
    }, 50);

  } finally {

    if (button) {
      button.disabled = false;
      button.textContent = originalText;
    }
  }
}


$("#closeForm")
  ?.addEventListener(
    "submit",
    async event => {
      event.preventDefault();
      await loadRecruitmentForManage();
    }
  );


$("#closePass")
  ?.addEventListener(
    "input",
    event => {

      const normalized =
        String(event.target?.value || "")
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, "")
          .slice(0, 8);

      if (event.target) {
        event.target.value = normalized;
      }

      if (
        loadedManagePass
        &&
        normalized !== loadedManagePass
      ) {
        clearLoadedManageRecruitment();
      }
    }
  );


$("#openManageActionBtn")
  ?.addEventListener(
    "click",
    () => {
      if (
        !loadedManagedRecruitment
        || loadedManagedRecruitment.type !== "union"
      ) {
        return;
      }

      populateManageEditForm();
    }
  );


$("#backManageActionBtn")
  ?.addEventListener(
    "click",
    () => {
      resetManageImageState();

      $("#manageEditPanel")
        ?.classList
        .add("hidden");

      resetManageActionMenu();

      $("#manageLoadedPanel")
        ?.scrollIntoView({
          behavior: "smooth",
          block: "start"
        });
    }
  );


$("#openManageEditBtn")
  ?.addEventListener(
    "click",
    () => {
      if (!loadedManagedRecruitment) {
        alert("先にPASSから募集内容を呼び出してください。");
        return;
      }

      populateManageEditForm();
    }
  );


$("#cancelManageEditBtn")
  ?.addEventListener(
    "click",
    () => {
      resetManageImageState();

      $("#manageEditPanel")
        ?.classList
        .add("hidden");

      $("#manageEditActionChoices")
        ?.classList
        .add("hidden");

      $("#managePrimaryActions")
        ?.classList
        .remove("hidden");

      $("#manageLoadedPanel")
        ?.scrollIntoView({
          behavior: "smooth",
          block: "start"
        });
    }
  );


$("#manageEditImage")
  ?.addEventListener(
    "change",
    event => {

      manageEditPreparedFile = null;

      if (manageEditObjectUrl) {
        URL.revokeObjectURL(manageEditObjectUrl);
        manageEditObjectUrl = null;
      }

      const file =
        event.target?.files?.[0] || null;

      const status =
        $("#manageEditImageStatus");

      if (!file) {
        $("#manageEditSelectedImageBox")
          ?.classList
          .add("hidden");

        if (status) {
          status.textContent =
            "未選択なら現在の画像をそのまま使用します。20MBまで。選択画像は自動で最適化されます。";
        }
        return;
      }

      if (!validatePreviewImageFile(file)) {
        event.target.value = "";
        $("#manageEditSelectedImageBox")
          ?.classList
          .add("hidden");
        return;
      }

      const remove =
        $("#manageRemoveImage");

      if (remove) {
        remove.checked = false;
      }

      manageEditObjectUrl =
        URL.createObjectURL(file);

      const preview =
        $("#manageEditSelectedImage");

      if (preview) {
        preview.src = manageEditObjectUrl;
      }

      $("#manageEditSelectedImageBox")
        ?.classList
        .remove("hidden");

      if (status) {
        status.textContent =
          `選択画像：${formatFileSize(file.size)} / 20MBまで（確認時に自動最適化）`;
      }
    }
  );


$("#manageRemoveImage")
  ?.addEventListener(
    "change",
    event => {

      if (!event.target?.checked) {
        return;
      }

      manageEditPreparedFile = null;

      if (manageEditObjectUrl) {
        URL.revokeObjectURL(manageEditObjectUrl);
        manageEditObjectUrl = null;
      }

      const fileInput =
        $("#manageEditImage");

      if (fileInput) {
        fileInput.value = "";
      }

      $("#manageEditSelectedImageBox")
        ?.classList
        .add("hidden");

      const status =
        $("#manageEditImageStatus");

      if (status) {
        status.textContent =
          "現在の登録画像を削除して再登録します。";
      }
    }
  );


async function prepareManageEditImage() {

  const inputFile =
    $("#manageEditImage")
      ?.files?.[0]
    ||
    null;

  if (!inputFile) {
    manageEditPreparedFile = null;
    return null;
  }

  if (!validatePreviewImageFile(inputFile)) {
    return null;
  }

  const button =
    $("#manageEditPreviewBtn");

  const originalText =
    button?.textContent || "再登録内容を確認する";

  if (button) {
    button.disabled = true;
    button.textContent = "画像を自動最適化中...";
  }

  try {

    manageEditPreparedFile =
      await optimizePreviewImageFile(inputFile);

    if (manageEditObjectUrl) {
      URL.revokeObjectURL(manageEditObjectUrl);
    }

    manageEditObjectUrl =
      URL.createObjectURL(manageEditPreparedFile);

    const preview =
      $("#manageEditSelectedImage");

    if (preview) {
      preview.src = manageEditObjectUrl;
    }

    $("#manageEditSelectedImageBox")
      ?.classList
      .remove("hidden");

    const status =
      $("#manageEditImageStatus");

    if (status) {
      status.textContent =
        inputFile === manageEditPreparedFile
          ? `選択画像：${formatFileSize(inputFile.size)}（そのまま使用できます）`
          : `自動最適化：${formatFileSize(inputFile.size)} → ${formatFileSize(manageEditPreparedFile.size)}`;
    }

    return manageEditPreparedFile;

  } catch (error) {

    console.error("再登録画像最適化エラー", error);
    manageEditPreparedFile = null;

    alert(
      "画像を自動最適化できませんでした。\n別のJPG / PNG / WebP画像を選択してください。"
    );

    return null;

  } finally {

    if (button) {
      button.disabled = false;
      button.textContent = originalText;
    }
  }
}


function getManageEditValues() {

  const item =
    loadedManagedRecruitment;

  if (!item) {
    return null;
  }

  const url =
    $("#manageEditUrl")
      ?.value
      .trim()
    ||
    "";

  if (!validRecruitmentUrl(url)) {
    alert(
      "募集記事URLが正しくありません。\nX・BlablaLink・DiscordなどのURLを入力してください。"
    );
    return null;
  }

  if (item.type === "commander") {

    const slv =
      Number(
        $("#manageEditSlv")
          ?.value
      );

    if (
      !Number.isInteger(slv)
      ||
      slv < 1
      ||
      slv > 1200
    ) {
      alert("SLVは1～1200で入力してください。");
      return null;
    }

    return {
      type: "commander",
      slv,
      unionRank: null,
      url
    };
  }

  const unionRank =
    $("#manageEditUnionRank")
      ?.value
    ||
    "";

  if (!unionRank) {
    alert("ユニオンランクを選択してください。");
    return null;
  }

  return {
    type: "union",
    slv: null,
    unionRank,
    url
  };
}


async function showManageEditPreview() {

  const item =
    loadedManagedRecruitment;

  if (!item) {
    alert("先にPASSから募集内容を呼び出してください。");
    return;
  }

  const values =
    getManageEditValues();

  if (!values) {
    return;
  }

  const inputFile =
    $("#manageEditImage")
      ?.files?.[0]
    ||
    null;

  if (inputFile) {
    const prepared =
      await prepareManageEditImage();

    if (!prepared) {
      return;
    }
  }

  const removeImage =
    $("#manageRemoveImage")
      ?.checked === true;

  const previewImageUrl =
    manageEditPreparedFile
      ? manageEditObjectUrl
      : removeImage
        ? ""
        : item.preview_image_url || "";

  const isUnion =
    item.type === "union";

  const detailHtml =
    isUnion
      ? `<div class="union-rank rank-${escapeHtml(getUnionRankClass(values.unionRank))}">${escapeHtml(values.unionRank)}</div>`
      : `<div class="slv">${escapeHtml(values.slv)}<small class="slv-label" style="color:#7b8085 !important;-webkit-text-fill-color:#7b8085 !important;text-shadow:none !important;-webkit-text-stroke:0 !important;"> SLV</small></div>`;

  const mediaHtml =
    buildRecruitmentPreviewMedia(
      values.url,
      previewImageUrl,
      item.x_embed_enabled !== false,
      item.force_preview_image === true && Boolean(previewImageUrl)
    );

  const host =
    $("#managePreviewCard");

  if (!host) {
    return;
  }

  host.innerHTML = `
    <article class="card ${isUnion ? "union-card" : "commander-card"}">
      <div class="card-head">
        <div class="type-with-new">
          <span class="recruitment-type">${isUnion ? "● ユニオン" : "● 指揮官"}</span>
          <span class="new-badge">🔥 NEW</span>
        </div>
        <span class="date">期限 14日後</span>
      </div>

      <div class="name">${escapeHtml(item.name || "")}</div>
      ${detailHtml}
      <div class="countdown">残り14日</div>

      <div class="x-post-area">
        ${mediaHtml}

        <a
          class="x-btn"
          href="${escapeHtml(values.url)}"
          target="_blank"
          rel="noopener noreferrer"
        >
          ${escapeHtml(getRecruitmentButtonLabel(values.url))}
        </a>
      </div>
    </article>
  `;

  $("#managePreviewModal")
    ?.classList
    .remove("hidden");

  if (isXRecruitmentUrl(values.url)) {
    setTimeout(renderXEmbeds, 0);
  }
}


$("#manageEditPreviewBtn")
  ?.addEventListener(
    "click",
    showManageEditPreview
  );


function closeManagePreview() {
  $("#managePreviewModal")
    ?.classList
    .add("hidden");
}


$("#managePreviewBack")
  ?.addEventListener(
    "click",
    closeManagePreview
  );

$("#managePreviewClose")
  ?.addEventListener(
    "click",
    closeManagePreview
  );

$("#managePreviewModal")
  ?.addEventListener(
    "click",
    event => {
      if (event.target?.id === "managePreviewModal") {
        closeManagePreview();
      }
    }
  );


function showManageResult(mode, result) {

  const isRenew =
    mode === "renew";

  const isStart =
    mode === "start";

  if ($("#manageResultTitle")) {
    $("#manageResultTitle").textContent =
      isRenew
        ? "再延長が完了しました！"
        : isStart
          ? "募集を開始しました！"
          : "再登録が完了しました！";
  }

  if ($("#manageResultSummary")) {
    $("#manageResultSummary").textContent =
      isRenew
        ? "募集内容は変更せず、掲載期限を本日から14日間に更新しました。"
        : isStart
          ? "会員登録はそのまま、求人広告を14日間の募集中へ切り替えました。"
          : "編集内容を反映し、掲載期限を本日から14日間に更新しました。";
  }

  // Web Push認証でPASSを省略した場合のみ、PASS表示とコピーを隠す。
  // 通常のPASS管理とDiscord管理の表示は従来どおり。
  const passBox = $("#manageResultPass")?.closest(".pass-box");
  const passWarning = $("#manageResultModal .manage-same-pass-warning");
  if (passBox) {
    passBox.classList.toggle("hidden", webPushManageMode);
  }
  if (passWarning) {
    if (webPushManageMode) {
      passWarning.textContent =
        "PASSは前回と同じです。\n登録時に発行されたPASSは変更されていません。\n今後の管理にも必要となるため、紛失しないよう大切に保管してください。";
      passWarning.style.whiteSpace = "pre-line";
    } else {
      passWarning.innerHTML =
        "※ PASSは前回と同じです。<br>次回の編集・再延長・締切にも、このPASSをそのまま使用してください。";
      passWarning.style.whiteSpace = "";
    }
  }
  if ($("#manageResultPass")) {
    $("#manageResultPass").textContent =
      loadedManagePass || (discordManageV1Mode ? "既存PASSは変更されません" : "--------");
  }

  if ($("#manageResultExpiry")) {
    $("#manageResultExpiry").textContent =
      result?.expires_at
        ? formatManageExpiryJst(result.expires_at)
        : "14日後";
  }

  $("#manageResultModal")
    ?.classList
    .remove("hidden");
}


function closeManageResult() {
  $("#manageResultModal")
    ?.classList
    .add("hidden");
}


$("#manageResultClose")
  ?.addEventListener(
    "click",
    closeManageResult
  );


$("#manageCopyPass")
  ?.addEventListener(
    "click",
    async () => {

      const pass =
        $("#manageResultPass")
          ?.textContent
        ||
        "";

      try {
        await navigator.clipboard.writeText(pass);

        const button =
          $("#manageCopyPass");

        if (button) {
          button.textContent = "コピーしました";
          setTimeout(() => {
            button.textContent = "PASSをコピー";
          }, 1500);
        }
      } catch (error) {
        console.error("再登録PASSコピーエラー", error);
        alert("PASSをコピーできませんでした。手動で保存してください。");
      }
    }
  );


$("#manageResultDone")
  ?.addEventListener(
    "click",
    () => {
      closeManageResult();
      clearLoadedManageRecruitment();
      $("#closeForm")?.reset();
      showPage("list");
    }
  );


$("#renewUnchangedBtn")
  ?.addEventListener(
    "click",
    async () => {

      if (
        !loadedManagedRecruitment
        ||
        (!loadedManagePassHash && !webPushManageMode)
      ) {
        alert("先にPASSから募集内容を呼び出してください。");
        return;
      }

      const ok =
        window.confirm(
          "募集内容は変更せず、掲載期限を本日から14日間に更新します。\n\n・一覧の一番上へ移動\n・NEW表示が復活\n・PASSは前回と同じ\n\n再延長しますか？"
        );

      if (!ok) {
        return;
      }

      const button =
        $("#renewUnchangedBtn");

      const originalText =
        button?.textContent || "🔄 内容そのままで14日再延長";

      if (button) {
        button.disabled = true;
        button.textContent = "再延長中...";
      }

      try {

        const isUnion =
          loadedManagedRecruitment.type === "union";

        const renewResponse = webPushManageMode
          ? await callWebPushManage("manage_renew")
          : await sb.rpc(
              isUnion ? "renew_union_recruitment_by_membership_pass" : "renew_recruitment_by_pass",
              {p_pass_hash: loadedManagePassHash}
            );
        const data = webPushManageMode ? [renewResponse.result] : renewResponse.data;
        const error = webPushManageMode ? null : renewResponse.error;

        if (error) {
          console.error("再延長エラー", error);
          alert("再延長に失敗しました。PASSを確認してもう一度お試しください。");
          return;
        }

        const renewData =
          Array.isArray(data)
            ? data[0]
            : data;

        loadedManagedRecruitment = {
          ...loadedManagedRecruitment,
          ...renewData,
          status: "open",
          member_expires_at:
            renewData?.member_expires_at
            ||
            loadedManagedRecruitment.member_expires_at
        };

        renderLoadedManageRecruitment();
        showManageResult("renew", renewData);

      } finally {

        if (button) {
          button.disabled = false;
          button.textContent = originalText;
        }
      }
    }
  );


$("#managePreviewConfirm")
  ?.addEventListener(
    "click",
    async () => {

      if (
        !loadedManagedRecruitment
        ||
        (!loadedManagePassHash && !discordManageV1SessionHash && !webPushManageMode)
      ) {
        alert("編集認証を取得できませんでした。もう一度呼び出してください。");
        return;
      }

      const values =
        getManageEditValues();

      if (!values) {
        closeManagePreview();
        return;
      }

      const inputFile =
        $("#manageEditImage")
          ?.files?.[0]
        ||
        null;

      if (
        inputFile
        &&
        !manageEditPreparedFile
      ) {
        const prepared =
          await prepareManageEditImage();

        if (!prepared) {
          return;
        }
      }

      const removeImage =
        !manageEditPreparedFile
        &&
        $("#manageRemoveImage")
          ?.checked === true;

      if (webPushManageMode && (manageEditPreparedFile || removeImage)) {
        alert("画像の変更には通常のPASS認証が必要です。PASS管理から操作してください。");
        return;
      }

      const button =
        $("#managePreviewConfirm");

      const originalText =
        button?.textContent || "この内容で再登録";

      if (button) {
        button.disabled = true;
        button.textContent = "再登録中...";
      }

      try {

        const isUnion =
          loadedManagedRecruitment.type === "union";

        const wasUnionRegisterOnly =
          isUnion
          &&
          getManagedRecruitmentStatus(
            loadedManagedRecruitment
          ) === "登録のみ";

        const useDiscordManage =
          isUnion && discordManageV1Mode && discordManageV1SessionHash;

        const rpcName =
          useDiscordManage
            ? "set_union_membership_recruiting_by_discord_manage_v1"
            : isUnion
              ? "set_union_membership_recruiting_by_pass"
              : "reregister_recruitment_by_pass";

        const rpcParams =
          useDiscordManage
            ? {
                p_session_hash: discordManageV1SessionHash,
                p_union_rank: values.unionRank,
                p_x_url: values.url,
                p_remove_preview_image: removeImage
              }
            : isUnion
              ? {
                  p_pass_hash: loadedManagePassHash,
                  p_union_rank: values.unionRank,
                  p_x_url: values.url,
                  p_remove_preview_image: removeImage
                }
              : {
                  p_pass_hash: loadedManagePassHash,
                  p_slv: values.slv,
                  p_union_rank: values.unionRank,
                  p_x_url: values.url,
                  p_remove_preview_image: removeImage
                };

        const webPushResult = webPushManageMode
          ? await callWebPushManage("manage_start", {
              union_rank: values.unionRank,
              x_url: values.url,
              remove_preview_image: removeImage
            })
          : null;
        const rpcResult = webPushManageMode ? null : await sb.rpc(rpcName, rpcParams);
        const data = webPushManageMode ? [webPushResult.result] : rpcResult.data;
        const error = webPushManageMode ? null : rpcResult.error;

        if (error) {

          console.error("PASS再登録エラー", error);

          const errorText =
            getErrorText(error);

          if (errorText.includes("INVALID_SLV")) {
            alert("SLVは1～1200で入力してください。");
          } else if (errorText.includes("INVALID_UNION_RANK")) {
            alert("ユニオンランクが正しくありません。");
          } else if (errorText.includes("INVALID_RECRUITMENT_URL")) {
            alert("募集記事URLが正しくありません。");
          } else if (errorText.includes("PASS_NOT_FOUND")) {
            alert("PASSが正しくありません。");
          } else {
            alert("再登録に失敗しました。もう一度お試しください。");
          }

          return;
        }

        const resultData =
          Array.isArray(data)
            ? data[0]
            : data;

        let uploadedImageUrl =
          resultData?.preview_image_url
          ||
          loadedManagedRecruitment.preview_image_url
          ||
          "";

        if (
          manageEditPreparedFile
          &&
          resultData?.id
        ) {
          try {
            uploadedImageUrl =
              discordManageV1Mode
                ? await uploadDiscordManageV1PreviewImage(
                    resultData.id,
                    discordManageV1SessionHash,
                    manageEditPreparedFile
                  )
                : await uploadRecruitmentPreviewImage(
                    loadedManagedRecruitment.type,
                    resultData.id,
                    loadedManagePassHash,
                    manageEditPreparedFile
                  );
          } catch (previewError) {
            console.error("再登録画像アップロードエラー", previewError);
            alert(
              "再登録は完了しましたが、画像の差し替えだけ失敗しました。\n募集自体は14日間で正常に再登録されています。"
            );
          }
        }

        loadedManagedRecruitment = {
          ...loadedManagedRecruitment,
          ...resultData,
          type: loadedManagedRecruitment.type,
          name: loadedManagedRecruitment.name,
          x_url: values.url,
          slv:
            values.type === "commander"
              ? values.slv
              : loadedManagedRecruitment.slv,
          union_rank:
            values.type === "union"
              ? values.unionRank
              : loadedManagedRecruitment.union_rank,
          preview_image_url:
            removeImage
              ? (manageEditPreparedFile ? uploadedImageUrl : "")
              : uploadedImageUrl,
          force_preview_image:
            removeImage
              ? false
              : loadedManagedRecruitment.force_preview_image,
          recruitment_id:
            isUnion
              ? resultData?.id
                || loadedManagedRecruitment.recruitment_id
              : loadedManagedRecruitment.recruitment_id,
          member_expires_at:
            resultData?.member_expires_at
            ||
            loadedManagedRecruitment.member_expires_at,
          status: "open"
        };

        closeManagePreview();
        $("#manageEditPanel")
          ?.classList
          .add("hidden");

        renderLoadedManageRecruitment();
        showManageResult(
          wasUnionRegisterOnly
            ? "start"
            : "edit",
          resultData
        );

        resetManageImageState();

      } finally {

        if (button) {
          button.disabled = false;
          button.textContent = originalText;
        }
      }
    }
  );


// 募集終了・登録削除専用ダイアログ。既存RPCの内容や呼出順序は変更しない。
function showManageActionDialog({ title, message, confirm = false, danger = false }) {
  return new Promise(resolve => {
    const overlay = document.getElementById("manageActionDialog");
    const panel = overlay?.querySelector(".manage-action-dialog-panel");
    const cancel = document.getElementById("manageActionDialogCancel");
    const accept = document.getElementById("manageActionDialogAccept");
    if (!overlay || !panel || !cancel || !accept) {
      resolve(confirm ? window.confirm(message) : (window.alert(message), true));
      return;
    }
    const previousFocus = document.activeElement;
    document.getElementById("manageActionDialogTitle").textContent = title;
    document.getElementById("manageActionDialogMessage").textContent = message;
    document.getElementById("manageActionDialogKicker").textContent = confirm ? "CONFIRM" : "INFORMATION";
    overlay.classList.toggle("is-danger", danger);
    cancel.classList.toggle("hidden", !confirm);
    accept.textContent = confirm ? (danger ? "削除する" : "確定する") : "閉じる";
    overlay.classList.remove("hidden");
    const finish = value => {
      overlay.classList.add("hidden");
      accept.removeEventListener("click", onAccept);
      cancel.removeEventListener("click", onCancel);
      document.removeEventListener("keydown", onKey);
      previousFocus?.focus?.();
      resolve(value);
    };
    const onAccept = () => finish(true);
    const onCancel = () => finish(false);
    const onKey = event => {
      if (event.key === "Escape") { event.preventDefault(); finish(false); }
      if (event.key === "Tab") {
        const targets = confirm ? [cancel, accept] : [accept];
        const active = document.activeElement;
        if (event.shiftKey && active === targets[0]) { event.preventDefault(); targets.at(-1).focus(); }
        else if (!event.shiftKey && active === targets.at(-1)) { event.preventDefault(); targets[0].focus(); }
      }
    };
    accept.addEventListener("click", onAccept);
    cancel.addEventListener("click", onCancel);
    document.addEventListener("keydown", onKey);
    (confirm ? cancel : accept).focus();
  });
}

// ========================================
// PASSで募集締切（従来機能を維持）
// ========================================

async function closeLoadedRecruitment() {

  if (!sb) {
    alert("Supabaseの設定がまだです。");
    return;
  }

  if (
    !loadedManagedRecruitment
    ||
    (
      !loadedManagePassHash
      &&
      !discordManageV1SessionHash
      &&
      !webPushManageMode
    )
  ) {
    alert("編集認証を取得できませんでした。もう一度呼び出してください。");
    return;
  }

  // --------------------------------------
  // ユニオン
  // 募集終了 = 会員解除ではない。
  // 求人広告だけ閉じて「登録のみ」に戻す。
  // --------------------------------------
  if (
    loadedManagedRecruitment.type === "union"
  ) {

    const ok =
      await showManageActionDialog({ title: "メンバー募集の終了", message: "メンバー募集を終了し、「登録のみ」に切り替えますか？\n\nユニオンの登録情報は削除されず、そのまま残ります。", confirm: true });

    if (!ok) {
      return;
    }

    const useDiscordManage =
      discordManageV1Mode
      &&
      Boolean(
        discordManageV1SessionHash
      );

    const stopResult = webPushManageMode
      ? await callWebPushManage("manage_stop")
      : await sb.rpc(
          useDiscordManage ? "stop_union_recruiting_by_discord_manage_v1" : "stop_union_recruiting_by_membership_pass",
          useDiscordManage ? {p_session_hash: discordManageV1SessionHash} : {p_pass_hash: loadedManagePassHash}
        );
    const data = webPushManageMode ? stopResult.closed : stopResult.data;
    const error = webPushManageMode ? null : stopResult.error;

    if (
      error
      ||
      data !== true
    ) {
      console.error(
        "ユニオン募集停止エラー",
        error || data
      );
      await showManageActionDialog({ title: "切り替え失敗", message: "募集状況を変更できませんでした。\nもう一度お試しください。" });
      return;
    }

    await showManageActionDialog({ title: "切り替え完了", message: "メンバー募集を終了し、「登録のみ」に切り替えました。\n\n登録状況は、メニューの「ユニオンリスト」からご確認ください。" });

    clearLoadedManageRecruitment();
    $("#closeForm")?.reset();

    await loadRecruitments();
    await loadTotalRegisteredUnionCount();

    showPage("list");
    return;
  }


  // --------------------------------------
  // 指揮官
  // 従来の締切処理を維持
  // --------------------------------------
  const ok =
    await showManageActionDialog({ title: "募集終了の確認", message: "募集を終了しますか？\n\n募集を終了すると、掲載情報は削除されます。", confirm: true, danger: true });

  if (!ok) {
    return;
  }

  const {
    data,
    error
  } =
    await sb.rpc(
      "close_recruitment_by_pass",
      {
        p_pass_hash:
          loadedManagePassHash
      }
    );

  if (error) {
    console.error("募集締切エラー", error);
    await showManageActionDialog({ title: "終了失敗", message: "募集を終了できませんでした。\nもう一度お試しください。" });
    return;
  }

  if (data === "commander_confirm") {

    const {
      data: commanderClosed,
      error: commanderError
    } =
      await sb.rpc(
        "close_commander_recruitment_by_pass",
        {
          p_pass_hash:
            loadedManagePassHash,
          p_close_reason:
            "graduated"
        }
      );

    if (commanderError) {
      console.error(
        "指揮官募集締切エラー",
        commanderError
      );
      await showManageActionDialog({ title: "終了失敗", message: "募集を終了できませんでした。\nもう一度お試しください。" });
      return;
    }

    if (commanderClosed !== true) {
      await showManageActionDialog({ title: "登録情報を確認できませんでした", message: "PASSが正しくないか、すでに募集が終了している可能性があります。" });
      return;
    }

    await showManageActionDialog({ title: "募集終了", message: "募集を終了し、掲載情報を削除しました。" });

    await loadGraduatedCommanderCount();

  } else {

    alert(
      "PASSが正しくないか、すでに募集終了しています。"
    );
    return;
  }

  clearLoadedManageRecruitment();
  $("#closeForm")?.reset();
  showPage("list");
}


$("#closeLoadedRecruitmentBtn")
  ?.addEventListener(
    "click",
    closeLoadedRecruitment
  );


// ========================================
// ユニオン会員解除
// 会員台帳から抹消し、再利用時は新規登録。
// ========================================

$("#deleteUnionMembershipBtn")
  ?.addEventListener(
    "click",
    async () => {

      if (
        !loadedManagedRecruitment
        ||
        loadedManagedRecruitment.type !== "union"
        ||
        !loadedManagePassHash
      ) {
        return;
      }

      const ok =
        await showManageActionDialog({ title: "登録情報の削除", message: "登録情報を削除しますか？\n\n削除すると掲載情報も削除され、元に戻すことはできません。", confirm: true, danger: true });

      if (!ok) {
        return;
      }

      const {
        data,
        error
      } =
        await sb.rpc(
          "delete_union_membership_by_pass",
          {
            p_pass_hash:
              loadedManagePassHash
          }
        );

      if (
        error
        ||
        data !== true
      ) {
        console.error(
          "ユニオン会員解除エラー",
          error || data
        );
        await showManageActionDialog({ title: "削除失敗", message: "登録情報を削除できませんでした。\nもう一度お試しください。" });
        return;
      }

      await showManageActionDialog({ title: "削除完了", message: "登録情報を削除しました。" });

      clearLoadedManageRecruitment();
      $("#closeForm")?.reset();

      await loadRecruitments();
      await loadTotalRegisteredUnionCount();

      showPage("list");
    }
  );


// ========================================
// v15 VIDEO TOP UI
// ========================================

function getMobileScrollShell() {

  const isSmartphone =
    window.matchMedia(
      "(max-width: 600px)"
    ).matches;

  const isTabletDevice =
    document.documentElement
      .classList
      .contains(
        "tablet-device"
      );

  if (
    !isSmartphone
    &&
    !isTabletDevice
  ) {
    return null;
  }

  return document.getElementById(
    "mobileScrollShell"
  );

}


function getElementTopInsideMobileShell(
  element,
  shell
) {

  if (
    !element
    ||
    !shell
  ) {
    return 0;
  }

  return (
    shell.scrollTop
    +
    element.getBoundingClientRect().top
    -
    shell.getBoundingClientRect().top
  );

}


function scrollAppToTop(
  behavior = "smooth"
) {

  const shell =
    getMobileScrollShell();

  if (shell) {

    shell.scrollTo({
      top: 0,
      left: 0,
      behavior
    });

    return;
  }

  window.scrollTo({
    top: 0,
    left: 0,
    behavior
  });

}


function scrollAppElementToTop(
  element,
  behavior = "smooth"
) {

  if (!element) {
    return;
  }

  const shell =
    getMobileScrollShell();

  if (shell) {

    shell.scrollTo({
      top:
        Math.max(
          0,
          getElementTopInsideMobileShell(
            element,
            shell
          )
        ),
      left: 0,
      behavior
    });

    return;
  }

  element.scrollIntoView({
    behavior,
    block: "start"
  });

}


function scrollToVideoTop() {

  scrollAppToTop(
    "smooth"
  );

}


function returnToVideoTop() {

  closeSiteMenu?.();

  document.body.classList.remove(
    "register-mode",
    "manage-mode"
  );

  document
    .querySelectorAll(".page")
    .forEach(page => {
      page.classList.remove("active");
    });

  document
    .getElementById("listPage")
    ?.classList.add("active");

  document
    .querySelectorAll("#bottomNav .um-footer-item[data-page]")
    .forEach(button => {
      button.classList.toggle(
        "active",
        button.dataset.page === "list"
      );
    });

  mobileFooterHideUntilTop =
    true;

  document
    .getElementById(
      "bottomNav"
    )
    ?.classList
    .remove(
      "is-visible"
    );

  scrollAppToTop("instant");

}



document
  .getElementById(
    "videoTopSwitch"
  )
  ?.addEventListener(
    "click",
    event => {

      event.preventDefault();
      event.stopPropagation();

      returnToVideoTop();

    }
  );


document
  .getElementById(
    "videoScrollButton"
  )
  ?.addEventListener(
    "click",
    () => {

      scrollAppElementToTop(
        document.getElementById(
          "listPage"
        ),
        "smooth"
      );

    }
  );


document
  .querySelectorAll(
    "[data-menu-action]"
  )
  .forEach(
    button => {

      button
        .addEventListener(
          "click",
          () => {

            const action =
              button.dataset
                .menuAction;

            closeSiteMenu();

            if (
              action ===
              "top"
            ) {

              returnToVideoTop();

              return;
            }

            if (
              action ===
              "commander"
            ) {

              setSearchType(
                "commander"
              );

              showPage(
                "list"
              );

              return;
            }

            if (
              action ===
              "union"
            ) {

              setSearchType(
                "union"
              );

              showPage(
                "list"
              );

              return;
            }

            if (
              action ===
              "register"
            ) {

              showPage(
                "register"
              );

              return;
            }

            if (
              action ===
              "manage"
            ) {

              showPage(
                "manage"
              );

            }

          }
        );

    }
  );


// Home behavior remains in app.js; the shared navigation owns menu opening.
document.querySelector("#bottomNav [data-um-home]")?.addEventListener("click", returnToVideoTop);

// 白い募集エリアまで来た時だけ
// スマホ / タブレット下部メニューを表示
const bottomNavigation =
  document.getElementById(
    "bottomNav"
  );

const listPageForNav =
  document.getElementById(
    "listPage"
  );

const mobileScrollShell =
  getMobileScrollShell();

let mobileFooterFramePending =
  false;

let mobileFooterHideUntilTop =
  false;


function updateMobileFooterVisibility() {

  if (
    !bottomNavigation
    ||
    !mobileScrollShell
    ||
    !listPageForNav
  ) {
    return;
  }

  const forceVisible =
    document.body
      .classList
      .contains(
        "register-mode"
      )
    ||
    document.body
      .classList
      .contains(
        "manage-mode"
      );

  if (forceVisible) {

    bottomNavigation
      .classList
      .add(
        "is-visible"
      );

    return;
  }

  /*
    TOPへ戻る操作中は、途中のスクロール位置で
    フッターが再表示されないように固定で隠す。
  */
  if (mobileFooterHideUntilTop) {

    bottomNavigation
      .classList
      .remove(
        "is-visible"
      );

    if (
      mobileScrollShell.scrollTop
        <= 8
    ) {
      mobileFooterHideUntilTop =
        false;
    }

    return;
  }

  /*
    スクロールを始めた直後にフッターを先にフェード表示。
    白いカードが上がって来るより先に出るので、
    レイヤーの切替感を目立たせない。
  */
  const revealAt =
    12;

  const hideAt =
    2;

  const footerIsVisible =
    bottomNavigation
      .classList
      .contains(
        "is-visible"
      );

  /*
    v37 smartphone footer hysteresis:
    hidden -> show at 12px
    visible -> hide only when nearly back at TOP (2px)
    No timer is used.
  */
  const shouldShow =
    footerIsVisible
      ? mobileScrollShell.scrollTop > hideAt
      : mobileScrollShell.scrollTop >= revealAt;

  bottomNavigation
    .classList
    .toggle(
      "is-visible",
      shouldShow
    );

}


function scheduleMobileFooterUpdate() {

  if (mobileFooterFramePending) {
    return;
  }

  mobileFooterFramePending =
    true;

  window
    .requestAnimationFrame(
      () => {

        mobileFooterFramePending =
          false;

        updateMobileFooterVisibility();

      }
    );

}


if (
  bottomNavigation
  &&
  listPageForNav
) {

  if (mobileScrollShell) {

    mobileScrollShell
      .addEventListener(
        "scroll",
        scheduleMobileFooterUpdate,
        {
          passive:
            true
        }
      );

    window
      .addEventListener(
        "resize",
        scheduleMobileFooterUpdate
      );

    window
      .requestAnimationFrame(
        updateMobileFooterVisibility
      );

  } else {

    /* Tablet keeps the existing behavior. */
    const bottomNavObserver =
      new IntersectionObserver(
        entries => {

          const visible =
            entries.some(
              entry =>
                entry.isIntersecting
                &&
                entry.boundingClientRect.top <=
                  window.innerHeight * 0.90
            );

          bottomNavigation
            .classList
            .toggle(
              "is-visible",
              visible
            );

        },
        {
          root:
            null,
          threshold:
            0,
          rootMargin:
            "0px 0px -10% 0px"
        }
      );

    bottomNavObserver
      .observe(
        listPageForNav
      );

  }

}


// register/manage時は常用ナビとして表示
const bodyModeObserver =
  new MutationObserver(
    () => {

      if (!bottomNavigation) {
        return;
      }

      const forceVisible =
        document.body
          .classList
          .contains(
            "register-mode"
          )
        ||
        document.body
          .classList
          .contains(
            "manage-mode"
          );

      if (forceVisible) {

        bottomNavigation
          .classList
          .add(
            "is-visible"
          );

        return;
      }

      if (mobileScrollShell) {
        scheduleMobileFooterUpdate();
      }

    }
  );

bodyModeObserver
  .observe(
    document.body,
    {
      attributes:
        true,
      attributeFilter:
        [
          "class"
        ]
    }
  );


// BOT / Creatorページからのリンク
function applyInitialRecruitmentView() {

  const params =
    new URLSearchParams(
      window.location.search
    );

  // Registration guide returns via a query parameter, not an element hash.
  // Avoid the browser's delayed native anchor scroll after showPage() runs.
  if (params.get("um_page") === "register") {
    showPage("register");
    return;
  }

  const requestedView =
    params.get(
      "view"
    );

  if (
    requestedView ===
    "union"
  ) {

    setSearchType(
      "union"
    );

  } else if (
    requestedView ===
    "commander"
  ) {

    setSearchType(
      "commander"
    );

  }

  const requestedHash =
    window.location.hash;

  // BOT / Creator のハンバーガー・フッターから
  // 募集登録 / PASS管理へ直接入れるようにする。
  // 既存の showPage() を使い、画面切替ロジックは増やさない。
  if (requestedHash === "#registerPage") {
    showPage("register");
    return;
  }

  if (requestedHash === "#managePage") {
    showPage("manage");
    return;
  }

  if (requestedHash === "#listPage") {
    const listPage = document.getElementById("listPage");
    if (listPage) {
      if (document.documentElement.classList.contains("tablet-device")) {
        mobileFooterHideUntilTop = false;
        scrollAppElementToTop(listPage, "instant");
        document.getElementById("bottomNav")?.classList.add("is-visible");
      } else {
        scrollAppElementToTop(listPage, "instant");
      }
    }
  }
}


// ========================================
// 起動
// ========================================

// アクセス解析は失敗しても本体へ影響させない
recordSiteAccess();

setSearchType(
  "commander"
);

applyInitialRecruitmentView();
void initializeDiscordRepublishV2();
void initializeDiscordManageV1();

// ========================================
// v51.4 スマホ / タブレット登録フォーム
// キーボード追従 + 登録確認モーダル visual viewport 対応
// 登録画面のみに限定し、他ページの挙動は変更しない。
// ========================================
(() => {

  const root = document.documentElement;
  const body = document.body;
  const visualViewport = window.visualViewport || null;
  const mobileQuery = window.matchMedia("(max-width: 1024px)");

  let baselineViewportHeight =
    visualViewport?.height || window.innerHeight || 0;

  let followFrame = 0;
  let lastLayoutWidth = window.innerWidth;

  function isTabletDevice() {
    return root.classList.contains("tablet-device");
  }

  function isMobileFormLayout() {
    return mobileQuery.matches || isTabletDevice();
  }

  function isEditableField(element) {
    if (!element || !(element instanceof HTMLElement)) {
      return false;
    }

    if (element.tagName === "TEXTAREA") {
      return true;
    }

    if (element.tagName !== "INPUT") {
      return false;
    }

    const type = String(element.getAttribute("type") || "text").toLowerCase();

    return ![
      "button",
      "submit",
      "reset",
      "checkbox",
      "radio",
      "file",
      "hidden",
      "range",
      "color"
    ].includes(type);
  }

  function activeRegisterField() {
    if (!body.classList.contains("register-mode")) {
      return null;
    }

    const active = document.activeElement;

    if (!isEditableField(active)) {
      return null;
    }

    return active.closest("#registerPage") ? active : null;
  }

  function readViewportMetrics() {
    const height =
      visualViewport?.height || window.innerHeight || 0;

    const offsetTop =
      Math.max(0, visualViewport?.offsetTop || 0);

    const activeField = activeRegisterField();

    /* キーボードが閉じている時にだけ通常時の最大高さを更新。
       アドレスバーの開閉では基準値が自然に追従する。 */
    if (!activeField && height > 0) {
      baselineViewportHeight =
        Math.max(baselineViewportHeight, height);
    }

    const keyboardHeight =
      Math.max(0, baselineViewportHeight - height);

    return {
      height,
      offsetTop,
      keyboardHeight,
      keyboardOpen:
        Boolean(activeField) && keyboardHeight >= 110
    };
  }

  function updateMobileLayoutClass() {
    root.classList.toggle(
      "form-mobile-layout",
      isMobileFormLayout()
    );
  }

  function updateViewportState() {
    updateMobileLayoutClass();

    const metrics = readViewportMetrics();
    const field = activeRegisterField();

    root.style.setProperty(
      "--app-vv-height",
      `${Math.max(1, Math.round(metrics.height))}px`
    );

    root.style.setProperty(
      "--app-vv-offset-top",
      `${Math.round(metrics.offsetTop)}px`
    );

    root.style.setProperty(
      "--app-keyboard-height",
      `${Math.round(metrics.keyboardHeight)}px`
    );

    body.classList.toggle(
      "form-input-active",
      isMobileFormLayout() && Boolean(field)
    );

    body.classList.toggle(
      "form-keyboard-open",
      isMobileFormLayout() && metrics.keyboardOpen
    );

    if (field) {
      scheduleFieldFollow(field, false);
    }
  }

  function followField(field, smooth = true) {
    if (
      !isMobileFormLayout()
      ||
      !body.classList.contains("register-mode")
      ||
      !isEditableField(field)
      ||
      !field.closest("#registerPage")
    ) {
      return;
    }

    const shell =
      document.getElementById("mobileScrollShell");

    if (!shell) {
      return;
    }

    const metrics = readViewportMetrics();
    const rect = field.getBoundingClientRect();

    /* 66pxヘッダーの下に少し余白を取り、
       下側はキーボードのすぐ上に約80pxの作業領域を残す。 */
    const safeTop =
      metrics.offsetTop + 82;

    const safeBottom =
      metrics.offsetTop + metrics.height - 20;

    const reserveBelowField =
      metrics.keyboardOpen ? 84 : 34;

    let delta = 0;

    if (rect.bottom + reserveBelowField > safeBottom) {
      delta =
        rect.bottom + reserveBelowField - safeBottom;
    } else if (rect.top < safeTop) {
      delta = rect.top - safeTop;
    }

    if (Math.abs(delta) < 2) {
      return;
    }

    shell.scrollBy({
      top: delta,
      left: 0,
      behavior: smooth ? "smooth" : "auto"
    });
  }

  function scheduleFieldFollow(field, smooth = true) {
    if (followFrame) {
      cancelAnimationFrame(followFrame);
    }

    followFrame = requestAnimationFrame(() => {
      followFrame = 0;
      followField(field, smooth);
    });
  }

  function settleFocusedField(field) {
    /* iOS / Androidでキーボードの開く速度が違うため、
       3段階だけ追従して最終位置を合わせる。 */
    [60, 180, 320].forEach((delay, index) => {
      setTimeout(() => {
        updateViewportState();
        followField(field, index === 0);
      }, delay);
    });
  }

  document.addEventListener(
    "focusin",
    event => {
      const field = event.target;

      if (
        !isMobileFormLayout()
        ||
        !body.classList.contains("register-mode")
        ||
        !isEditableField(field)
        ||
        !field.closest("#registerPage")
      ) {
        return;
      }

      body.classList.add("form-input-active");
      updateViewportState();
      settleFocusedField(field);
    },
    true
  );

  document.addEventListener(
    "focusout",
    () => {
      setTimeout(() => {
        updateViewportState();
      }, 80);
    },
    true
  );

  function handleViewportChange() {
    const width = window.innerWidth;

    /* 端末回転時だけ基準高さを作り直す。 */
    if (Math.abs(width - lastLayoutWidth) > 80) {
      lastLayoutWidth = width;
      baselineViewportHeight =
        visualViewport?.height || window.innerHeight || baselineViewportHeight;
    }

    updateViewportState();
  }

  window.addEventListener(
    "resize",
    handleViewportChange,
    { passive: true }
  );

  visualViewport?.addEventListener(
    "resize",
    handleViewportChange,
    { passive: true }
  );

  visualViewport?.addEventListener(
    "scroll",
    handleViewportChange,
    { passive: true }
  );

  if (typeof mobileQuery.addEventListener === "function") {
    mobileQuery.addEventListener(
      "change",
      handleViewportChange
    );
  }

  /* 登録確認モーダル表示時、visual viewport の最新値を即反映。 */
  const previewModal =
    document.getElementById("registrationPreviewModal");

  if (previewModal) {
    const previewObserver =
      new MutationObserver(() => {
        if (!previewModal.classList.contains("hidden")) {
          updateViewportState();

          requestAnimationFrame(() => {
            previewModal.scrollTop = 0;

            const previewCard =
              document.getElementById("registrationPreviewCard");

            if (previewCard) {
              previewCard.scrollTop = 0;
            }
          });
        }
      });

    previewObserver.observe(
      previewModal,
      {
        attributes: true,
        attributeFilter: ["class"]
      }
    );
  }

  updateViewportState();

})();

// ========================================
// v51.7 登録最終確認画面 安定化
// PC / smartphone / tablet 共通
// - 実際の上部メニューバー下端を取得
// - 最終確認中だけ下部固定ナビを隠す
// - 開くたびスクロール先頭へ戻す
// ========================================
(() => {
  const root = document.documentElement;
  const body = document.body;
  const modal = document.getElementById("registrationPreviewModal");
  const topbar = document.querySelector(".um-shared-header");

  if (!body || !modal) {
    return;
  }

  let wasOpen = false;
  let syncFrame = 0;

  function updatePreviewViewportMetrics() {
    const rect = topbar?.getBoundingClientRect();

    /*
      上端は実際のヘッダー高さ、縦幅は visualViewport を使用する。
      iPhone / iPad のアドレスバー・下部ブラウザUIが出入りしても、
      最終確認画面のスクロール領域を「今見えている画面」に合わせる。
    */
    const headerHeight =
      Number.isFinite(rect?.height) && rect.height > 0
        ? rect.height
        : (parseFloat(getComputedStyle(root).getPropertyValue("--index-header-height")) || 64);

    const viewportHeight =
      window.visualViewport?.height
      ||
      window.innerHeight
      ||
      document.documentElement.clientHeight
      ||
      1;

    const safeTop =
      Math.max(0, Math.round(headerHeight));

    const availableHeight =
      Math.max(180, Math.round(viewportHeight - safeTop));

    root.style.setProperty(
      "--registration-preview-top",
      `${safeTop}px`
    );

    root.style.setProperty(
      "--registration-preview-height",
      `${availableHeight}px`
    );
  }

  function syncRegistrationPreviewLayout() {
    updatePreviewViewportMetrics();

    const open = !modal.classList.contains("hidden");

    body.classList.toggle(
      "registration-preview-open",
      open
    );

    if (open && !wasOpen) {
      requestAnimationFrame(() => {
        modal.scrollTop = 0;

        const previewCard =
          document.getElementById("registrationPreviewCard");

        if (previewCard) {
          previewCard.scrollTop = 0;
        }
      });
    }

    wasOpen = open;
  }

  function schedulePreviewLayoutSync() {
    if (syncFrame) {
      cancelAnimationFrame(syncFrame);
    }

    syncFrame = requestAnimationFrame(() => {
      syncFrame = 0;
      syncRegistrationPreviewLayout();
    });
  }

  const observer = new MutationObserver(
    schedulePreviewLayoutSync
  );

  observer.observe(
    modal,
    {
      attributes: true,
      attributeFilter: ["class"]
    }
  );

  window.addEventListener(
    "resize",
    schedulePreviewLayoutSync,
    { passive: true }
  );

  window.visualViewport?.addEventListener(
    "resize",
    schedulePreviewLayoutSync,
    { passive: true }
  );

  window.visualViewport?.addEventListener(
    "scroll",
    schedulePreviewLayoutSync,
    { passive: true }
  );

  syncRegistrationPreviewLayout();
})();



/* Recruitment cards: single scroll-focus controller for commander, union and X. */
(() => {
  const list = document.getElementById("recruitmentList");
  if (!list || !getRecruitmentPane()) return;

  const selector = "article.card.commander-card, article.card.union-card, article.card.x-collected-card";
  const touchScreen = window.matchMedia("(hover: none), (pointer: coarse)");
  let frame = 0;
  let scrollTarget = null;

  function paint() {
    frame = 0;
    const cards = [...(getRecruitmentPane()?.querySelectorAll(selector) || [])]
      .filter(card=>card.dataset.xEmbedSuppressed!=="true");
    if (!touchScreen.matches || !list.getClientRects().length || !cards.length) {
      cards.forEach(card => card.classList.remove("is-scroll-highlight"));
      return;
    }

    const shell = getMobileScrollShell();
    const viewport = shell ? shell.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
    const centerY = (viewport.top + viewport.bottom) / 2;
    const rows = [];

    // Group by actual on-screen row, including two-column tablet cards.
    for (const card of cards) {
      const rect = card.getBoundingClientRect();
      const row = rows.find(item => Math.abs(item.top - rect.top) <= 2);
      if (row) row.cards.push(card);
      else rows.push({ top: rect.top, cards: [card] });
    }
    rows.sort((a, b) => a.top - b.top);

    const visibleRows = rows.map(row => {
      const rects = row.cards.map(card => card.getBoundingClientRect());
      const top = Math.min(...rects.map(rect => rect.top));
      const bottom = Math.max(...rects.map(rect => rect.bottom));
      const overlap = Math.max(0, Math.min(bottom, viewport.bottom) - Math.max(top, viewport.top));
      return { cards: row.cards, top, bottom, overlap };
    }).filter(row => row.overlap > 0);

    if (!visibleRows.length) {
      cards.forEach(card => card.classList.remove("is-scroll-highlight"));
      return;
    }

    const scroller = shell || document.scrollingElement || document.documentElement;
    const maxScroll = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
    const atTop = scroller.scrollTop <= 8;
    const atBottom = maxScroll - scroller.scrollTop <= 8;
    const first = visibleRows[0];
    const last = visibleRows[visibleRows.length - 1];
    let chosen = null;

    // Same edge rule as UNION LIST: the final row wins at the actual bottom,
    // even when short commander/union cards never reach the viewport center.
    if (atBottom && last.cards.includes(cards[cards.length - 1])) {
      chosen = last;
    } else if (atTop && first.cards.includes(cards[0])) {
      chosen = first;
    } else {
      chosen = visibleRows.reduce((best, row) => {
        const distance = Math.abs((row.top + row.bottom) / 2 - centerY);
        return !best || distance < best.distance ? { ...row, distance } : best;
      }, null);
    }

    const selected = new Set(chosen.cards);
    cards.forEach(card => card.classList.toggle("is-scroll-highlight", selected.has(card)));
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(paint);
  }

  function bindScroll() {
    const next = getMobileScrollShell() || window;
    if (scrollTarget !== next) {
      scrollTarget?.removeEventListener("scroll", schedule);
      scrollTarget = next;
      scrollTarget.addEventListener("scroll", schedule, { passive: true });
    }
    schedule();
  }

  const observer = new MutationObserver(schedule);
  list.querySelectorAll(":scope > [data-recruitment-pane]").forEach(pane =>
    observer.observe(pane, {childList:true,attributes:true,attributeFilter:["hidden"]}));
  new MutationObserver(schedule).observe(list,{subtree:true,attributes:true,attributeFilter:["data-x-embed-suppressed"]});
  touchScreen.addEventListener?.("change", bindScroll);
  window.addEventListener("resize", bindScroll, { passive: true });
  bindScroll();
})();


/* RECRUITMENTS: show the actual number of currently rendered cards. */
(() => {
  const list = document.getElementById("recruitmentList");
  if (!list || !getRecruitmentPane()) return;
  const updateCount = () => {
    const count = getVisibleRecruitmentCards(getRecruitmentPane()).length;
    document.querySelectorAll("#listPage .recruitment-filter-count-value")
      .forEach(node => { node.textContent = String(count); });
  };
  const observer = new MutationObserver(updateCount);
  list.querySelectorAll(":scope > [data-recruitment-pane]").forEach(pane =>
    observer.observe(pane, {childList:true,attributes:true,attributeFilter:["hidden"]}));
  new MutationObserver(updateCount).observe(list,{subtree:true,attributes:true,attributeFilter:["data-x-embed-suppressed"]});
  updateCount();
})();

/* PASS management help: explicit accessible toggle (no native details clipping). */
document.addEventListener("click", event => {
  const toggle = event.target.closest?.("#manageHelpToggle");
  if (!toggle) return;
  const content = document.getElementById("manageHelpContent");
  if (!content) return;
  const opening = content.hidden;
  content.hidden = !opening;
  toggle.setAttribute("aria-expanded", String(opening));
  toggle.textContent = (opening ? "▼" : "▶") + " 使い方を見る";
});
