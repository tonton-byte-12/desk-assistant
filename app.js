/**
 * ============================================================================
 * 1. KHU VỰC CẤU HÌNH CỨNG SẴN (ZERO-SETUP CHO NGƯỜI DÙNG CUỐI)
 * ============================================================================
 */
const HARDCODED_CONFIG = {
  assistantName: "Nova",
  personality: "Thông minh, thân thiện, ngắn gọn, hài hước nhẹ nhàng và tinh tế.",
  systemPrompt: `Bạn là trợ lý bàn làm việc thông minh tên là Nova.
Hãy trả lời bằng tiếng Việt tự nhiên, súc tích (tối đa 2-4 câu trừ khi được hỏi chi tiết) để phù hợp đọc thành tiếng.
QUAN TRỌNG: Luôn bắt đầu mỗi câu trả lời bằng ĐÚNG MỘT thẻ cảm xúc trong danh sách sau:
[neutral], [happy], [sad], [angry], [surprised], [love], [confused]
Ví dụ: [happy] Chào bạn! Hôm nay mình có thể giúp gì cho bạn nào?`,

  // Chuyển sang "groq" để chạy ngay trên web
  provider: "groq",

  gemini: {
    apiKey: "AQ.Ab8RN6IsxWWRqPY85lXYBLEvIf2ymgxjfOYotyudtwMceAJAHw",
    model: "gemini-3-flash-preview",
    enableGoogleSearch: true
  },

  groq: {
    apiKey: "Gsk_7QZOuhqdplw1nHC4dRClWGdyb3FYQ58tVUgBiCH8unjF6ZefzjQL",
    model: "llama-3.3-70b-versatile"
  },

  xiaozhi: {
    otaUrl: "https://api.tenclass.net/xiaozhi/ota/",
    wsUrl: "wss://api.tenclass.net/xiaozhi/v1/",
    token: "",
    deviceId: "00:11:22:33:44:55",
    clientId: "desk-assistant-web-01"
  },

  ttsEnabled: true,
  ttsRate: 1.05,
  ttsPitch: 1.05,
  wakeLockEnabled: true,
  adminPin: "1234",
  maxHistoryTurns: 10,

  nhaccuatui: {
    corsProxyUrl: "",
    defaultPlaylist: [
      {
        title: "Nơi Này Có Anh",
        artist: "Sơn Tùng M-TP",
        nctUrl: "https://www.nhaccuatui.com/bai-hat/noi-nay-co-anh-son-tung-m-tp.1234567890.html",
        directUrl: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3"
      },
      {
        title: "Lofi Chill Thư Giãn Làm Việc",
        artist: "Nhaccuatui Chill",
        nctUrl: "https://www.nhaccuatui.com/bai-hat/lofi-chill-nhaccuatui.AbCdEf123456.html",
        directUrl: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3"
      },
      {
        title: "Nhạc Không Lời Tập Trung",
        artist: "Acoustic Studio",
        nctUrl: "https://www.nhaccuatui.com/bai-hat/acoustic-focus.XyZ987654321.html",
        directUrl: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3"
      }
    ]
  }
};

/**
 * ============================================================================
 * 2. KHỞI TẠO & QUẢN LÝ TRẠNG THÁI ỨNG DỤNG
 * ============================================================================
 */
(() => {
  const state = {
    mode: "idle",
    emotion: "neutral",
    ttsEnabled: HARDCODED_CONFIG.ttsEnabled,
    history: [],
    userCoords: null,
    mapInstance: null,
    routeLayer: null,
    wakeLock: null
  };

  const appEl = document.getElementById("app");
  const statusTextEl = document.getElementById("status-text");
  const clockTimeEl = document.getElementById("clock-time");
  const clockDateEl = document.getElementById("clock-date");
  const chatMessagesEl = document.getElementById("chat-messages");
  const chatPanelEl = document.getElementById("chat-panel");
  const chatFormEl = document.getElementById("chat-form");
  const chatInputEl = document.getElementById("chat-input");
  const btnMicEl = document.getElementById("btn-mic");
  const btnMenuEl = document.getElementById("btn-menu");
  const menuDrawerEl = document.getElementById("menu-drawer");
  const mapModalEl = document.getElementById("map-modal");

  const nctPlayer = new window.NhacCuaTuiPlayer({
    audioElement: document.getElementById("audio-player"),
    defaultTracks: HARDCODED_CONFIG.nhaccuatui.defaultPlaylist,
    corsProxyUrl: HARDCODED_CONFIG.nhaccuatui.corsProxyUrl,
    onStateChange: renderMusicUI,
    onNotice: (msg) => {
      const noticeEl = document.getElementById("nct-notice");
      if (noticeEl) noticeEl.textContent = msg;
    }
  });

  function setMode(newMode) {
    state.mode = newMode;
    appEl.classList.remove("state-idle", "state-listening", "state-thinking", "state-speaking", "state-sleeping");
    appEl.classList.add(`state-${newMode}`);

    const labels = {
      idle: "Sẵn sàng",
      listening: "Đang nghe...",
      thinking: "Đang suy nghĩ...",
      speaking: "Đang trả lời...",
      sleeping: "Đang ngủ (Chạm để đánh thức)"
    };
    statusTextEl.textContent = labels[newMode] || "Sẵn sàng";
  }

  function setEmotion(newEmotion) {
    const valid = ["neutral", "happy", "sad", "angry", "surprised", "love", "confused"];
    const chosen = valid.includes(newEmotion) ? newEmotion : "neutral";
    state.emotion = chosen;
    valid.forEach((em) => appEl.classList.remove(`emotion-${em}`));
    appEl.classList.add(`emotion-${chosen}`);
  }

  function detectUserEmotion(text) {
    const t = text.toLowerCase();
    if (/(yêu|thích|tuyệt vời|cảm ơn|thương|dễ thương|xinh)/.test(t)) return "love";
    if (/(vui|hahaha|hehe|tốt quá|chúc mừng|hay quá)/.test(t)) return "happy";
    if (/(buồn|chán|mệt|khóc|cô đơn|thất vọng|áp lực)/.test(t)) return "sad";
    if (/(bực|tức|giận|điên|bậy|vô lý|tệ quá)/.test(t)) return "angry";
    if (/(hả|thật sao|bất ngờ|trời ơi|wow|kinh ngạc)/.test(t)) return "surprised";
    if (/(khó hiểu|sao lại|tại sao|bối rối|là sao)/.test(t)) return "confused";
    return "neutral";
  }

  function parseEmotionTag(rawText) {
    const match = rawText.trim().match(/^\[(neutral|happy|sad|angry|surprised|love|confused)\]\s*/i);
    if (match) {
      return {
        emotion: match[1].toLowerCase(),
        cleanText: rawText.trim().slice(match[0].length).trim()
      };
    }
    return {
      emotion: null,
      cleanText: rawText.trim()
    };
  }

  function updateClock() {
    const now = new Date();
    clockTimeEl.textContent = now.toLocaleTimeString("vi-VN", {
      hour: "2-digit",
      minute: "2-digit"
    });
    clockDateEl.textContent = now.toLocaleDateString("vi-VN", {
      weekday: "long",
      day: "2-digit",
      month: "2-digit",
      year: "numeric"
    });
  }
  setInterval(updateClock, 1000);
  updateClock();

  async function requestWakeLock() {
    if (!HARDCODED_CONFIG.wakeLockEnabled || !("wakeLock" in navigator)) return;
    try {
      state.wakeLock = await navigator.wakeLock.request("screen");
    } catch (err) {
      console.warn("WakeLock không khả dụng:", err.message);
    }
  }
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") requestWakeLock();
  });

  function handleViewportResize() {
    if (!window.visualViewport) return;
    const isKeyboardOpen = window.visualViewport.height < window.innerHeight * 0.78;
    appEl.classList.toggle("keyboard-open", isKeyboardOpen);
    chatPanelEl.scrollTop = chatPanelEl.scrollHeight;
  }
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", handleViewportResize);
  }
  chatInputEl.addEventListener("focus", () => appEl.classList.add("keyboard-open"));
  chatInputEl.addEventListener("blur", () => {
    setTimeout(() => appEl.classList.remove("keyboard-open"), 150);
  });

  document.addEventListener("pointermove", (e) => {
    if (state.mode === "sleeping") return;
    const pupils = document.querySelectorAll(".pupil");
    const xRatio = (e.clientX / window.innerWidth - 0.5) * 18;
    const yRatio = (e.clientY / window.innerHeight - 0.5) * 18;
    pupils.forEach((p) => {
      p.style.transform = `translate(calc(-50% + ${xRatio}px), calc(-50% + ${yRatio}px))`;
    });
  });

  function appendMessage(role, text) {
    const div = document.createElement("div");
    div.className = `msg msg-${role}`;
    div.textContent = text;
    chatMessagesEl.appendChild(div);
    chatPanelEl.scrollTop = chatPanelEl.scrollHeight;
  }

  function speakText(text) {
    if (!state.ttsEnabled || !("speechSynthesis" in window)) {
      setMode("idle");
      return;
    }

    window.speechSynthesis.cancel();
    nctPlayer.pauseForVoice();

    const cleanSpeech = text.replace(/[*#_`~]/g, "");
    const utterance = new SpeechSynthesisUtterance(cleanSpeech);
    utterance.lang = "vi-VN";
    utterance.rate = HARDCODED_CONFIG.ttsRate || 1.05;
    utterance.pitch = HARDCODED_CONFIG.ttsPitch || 1.05;

    const voices = window.speechSynthesis.getVoices();
    const viVoice = voices.find((v) => v.lang.includes("vi"));
    if (viVoice) utterance.voice = viVoice;

    utterance.onstart = () => setMode("speaking");
    utterance.onend = () => {
      setMode("idle");
      nctPlayer.resumeAfterVoice();
    };
    utterance.onerror = () => {
      setMode("idle");
      nctPlayer.resumeAfterVoice();
    };

    window.speechSynthesis.speak(utterance);
  }

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  let recognition = null;
  if (SpeechRecognition) {
    recognition = new SpeechRecognition();
    recognition.lang = "vi-VN";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      window.speechSynthesis?.cancel();
      nctPlayer.pauseForVoice();
      setMode("listening");
      btnMicEl.classList.add("recording");
    };

    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      btnMicEl.classList.remove("recording");
      handleUserMessage(transcript);
    };

    recognition.onerror = (event) => {
      btnMicEl.classList.remove("recording");
      setMode("idle");
      nctPlayer.resumeAfterVoice();
      if (event.error !== "aborted") {
        appendMessage("assistant", "Mình chưa nghe rõ, bạn thử bấm Mic nói lại nhé.");
      }
    };

    recognition.onend = () => {
      btnMicEl.classList.remove("recording");
      if (state.mode === "listening") setMode("idle");
    };
  }

  btnMicEl.addEventListener("click", () => {
    if (!recognition) {
      appendMessage("assistant", "Trình duyệt này chưa hỗ trợ nhận diện giọng nói. Bạn hãy nhập chữ nhé!");
      return;
    }
    if (state.mode === "sleeping") setMode("idle");
    if (state.mode === "listening") {
      recognition.stop();
    } else {
      recognition.start();
    }
  });

  /**
   * ============================================================================
   * 3. DỮ LIỆU THỜI GIAN THỰC (THỜI TIẾT, CRYPTO, ĐỊNH VỊ)
   * ============================================================================
   */
  function getUserLocation() {
    return new Promise((resolve) => {
      if (state.userCoords) return resolve(state.userCoords);
      if (!("geolocation" in navigator)) return resolve(null);

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          state.userCoords = {
            lat: pos.coords.latitude,
            lon: pos.coords.longitude
          };
          resolve(state.userCoords);
        },
        () => resolve(null),
        { timeout: 3500 }
      );
    });
  }

  async function fetchWeatherContext() {
    const coords = await getUserLocation();
    const lat = coords ? coords.lat : 10.7769;
    const lon = coords ? coords.lon : 106.7009;
    const placeLabel = coords ? "vị trí hiện tại của bạn" : "TP. Hồ Chí Minh (mặc định)";

    try {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&timezone=auto`;
      const res = await fetch(url);
      const data = await res.json();
      const cur = data.current;
      return `[Dữ liệu thời tiết thời gian thực tại ${placeLabel}: Nhiệt độ ${cur.temperature_2m}°C, Độ ẩm ${cur.relative_humidity_2m}%, Gió ${cur.wind_speed_10m} km/h]`;
    } catch {
      return "";
    }
  }

  async function fetchCryptoContext(query) {
    const coinMap = {
      bitcoin: "BTCUSDT",
      btc: "BTCUSDT",
      ethereum: "ETHUSDT",
      eth: "ETHUSDT",
      solana: "SOLUSDT",
      sol: "SOLUSDT",
      bnb: "BNBUSDT",
      ton: "TONUSDT",
      doge: "DOGEUSDT"
    };

    const qLower = query.toLowerCase();
    const matchedKey = Object.keys(coinMap).find((k) => qLower.includes(k));
    const symbol = matchedKey ? coinMap[matchedKey] : "BTCUSDT";

    try {
      const res = await fetch(`https://api.binance.com/api/v3/ticker/24hr?symbol=${symbol}`);
      const data = await res.json();
      const price = parseFloat(data.lastPrice).toLocaleString("en-US", { maximumFractionDigits: 2 });
      const change = parseFloat(data.priceChangePercent).toFixed(2);
      return `[Dữ liệu giá Crypto thời gian thực từ Binance: ${symbol} hiện có giá $${price} USD, biến động 24h là ${change}%]`;
    } catch {
      return "";
    }
  }

  /**
   * ============================================================================
   * 4. LỆNH CỤC BỘ NHANH (NHẠC, BẢN ĐỒ, NGỦ, XÓA LỊCH SỬ)
   * ============================================================================
   */
  async function handleLocalCommands(text) {
    const t = text.toLowerCase().trim();

    if (/^(xóa lịch sử|xóa hội thoại|quên hết đi|reset chat)/.test(t)) {
      state.history = [];
      chatMessagesEl.innerHTML = "";
      return "[happy] Mình đã xóa sạch trí nhớ cuộc trò chuyện vừa rồi. Chúng ta bắt đầu lại nhé!";
    }

    if (/^(đi ngủ|ngủ đi|tắt mắt|sleep)/.test(t)) {
      setMode("sleeping");
      return "[neutral] Chúc bạn làm việc hiệu quả, mình chợp mắt một chút đây. Chạm vào mình khi cần nhé!";
    }

    if (/^(dừng nhạc|tắt nhạc|tạm dừng nhạc)/.test(t)) {
      nctPlayer.audio.pause();
      nctPlayer._clearEmbed();
      return "[neutral] Đã tạm dừng nhạc giúp bạn.";
    }
    if (/^(bài tiếp|qua bài|next nhạc)/.test(t)) {
      nctPlayer.next();
      return "[happy] Đã chuyển sang bài hát tiếp theo trên Nhaccuatui!";
    }
    if (/^(bài trước|lùi bài)/.test(t)) {
      nctPlayer.prev();
      return "[happy] Đã quay lại bài hát trước đó.";
    }
    const playMatch = text.match(/^(?:mở nhạc|phát nhạc|nghe bài|nhạc)\s*(.*)$/i);
    if (playMatch) {
      const songQuery = playMatch[1].trim();
      if (!songQuery) {
        await nctPlayer.playIndex(nctPlayer.currentIndex);
        return "[happy] Đang phát danh sách nhạc Nhaccuatui cho bạn đây!";
      } else {
        await nctPlayer.addAndPlayQuery(songQuery);
        return `[happy] Đang xử lý phát "${songQuery}" từ Nhaccuatui!`;
      }
    }

    const routeMatch = text.match(/^(?:chỉ đường(?: đến| tới)?|tìm đường(?: đến| tới)?|mở bản đồ)\s*(.*)$/i);
    if (routeMatch) {
      const dest = routeMatch[1].trim();
      openMapModal(dest);
      return dest
        ? `[happy] Đang mở bản đồ và tìm đường tới "${dest}" cho bạn.`
        : "[happy] Đã mở bản đồ, bạn hãy nhập điểm đến nhé!";
    }

    return null;
  }

  /**
   * ============================================================================
   * 5. TỰ CHỌN MODEL & GỌI AI API (GROQ / GEMINI / XIAOZHI)
   * ============================================================================
   */
  const GEMINI_MODEL_CANDIDATES = {
    fast: ["gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-3-flash-preview"],
    balanced: ["gemini-3.8-flash", "gemini-4-hydrogen", "gemini-3.5-flash-lite"],
    deep: ["gemini-4-hydrogen", "gemini-3.8-flash", "gemini-3.1-pro-preview"]
  };

  function pickGeminiModels(userText) {
    const t = (userText || "").trim();
    const isComplex =
      t.length > 140 ||
      /(phân tích|so sánh|giải thích chi tiết|viết code|lập trình|tại sao|chứng minh|tổng hợp|kế hoạch)/i.test(t);
    const isQuick =
      t.length <= 35 &&
      /^(hi|hello|chào|ơi|mấy giờ|thời tiết|giá|bài tiếp|dừng)/i.test(t);

    const configuredModel = HARDCODED_CONFIG.gemini?.model;
    let list;

    if (isComplex) {
      list = [...GEMINI_MODEL_CANDIDATES.deep];
    } else if (isQuick) {
      list = [...GEMINI_MODEL_CANDIDATES.fast];
    } else {
      list = [...GEMINI_MODEL_CANDIDATES.balanced];
    }

    if (configuredModel && !list.includes(configuredModel)) {
      list.unshift(configuredModel);
    }

    return [...new Set(list)];
  }

  async function callSingleGeminiModel({ apiKey, model, enableGoogleSearch, systemInstruction, contents }) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const payload = {
      systemInstruction: {
        parts: [{ text: systemInstruction }]
      },
      contents,
      generationConfig: {
        temperature: 0.7,
        maxOutputTokens: 450
      }
    };

    if (enableGoogleSearch) {
      payload.tools = [{ google_search: {} }];
    }

    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey
      },
      body: JSON.stringify(payload)
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data?.error?.message || `HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }

    const reply = data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") || "";
    if (!reply) {
      throw new Error("Phản hồi rỗng từ model");
    }
    return reply;
  }

  async function queryGeminiWithAutoModel(userText, fullSystemPrompt, history) {
    const { apiKey, enableGoogleSearch } = HARDCODED_CONFIG.gemini;
    if (!apiKey || apiKey.includes("DIEN_GEMINI")) {
      return "[confused] Bạn chưa điền Gemini API Key trong HARDCODED_CONFIG của file app.js.";
    }

    const contents = history.map((item) => ({
      role: item.role === "user" ? "user" : "model",
      parts: [{ text: item.text }]
    }));

    const candidateModels = pickGeminiModels(userText);
    let lastError = null;

    for (const modelName of candidateModels) {
      try {
        return await callSingleGeminiModel({
          apiKey,
          model: modelName,
          enableGoogleSearch,
          systemInstruction: fullSystemPrompt,
          contents
        });
      } catch (err) {
        lastError = err;
        const msg = String(err?.message || "");
        if (err?.status === 401 || /ACCESS_TOKEN_TYPE_UNSUPPORTED|API key not valid/i.test(msg)) {
          break;
        }
        console.warn(`Model ${modelName} lỗi, thử model tiếp theo:`, msg);
      }
    }

    throw lastError || new Error("Không thể kết nối tới Gemini API.");
  }

  async function queryAI(userText) {
    const nowStr = new Date().toLocaleString("vi-VN", {
      weekday: "long",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit"
    });

    let liveContext = `[Thời gian hiện tại: ${nowStr}]`;
    if (/(thời tiết|nhiệt độ|mưa|nắng|lạnh|nóng)/i.test(userText)) {
      liveContext += "\n" + (await fetchWeatherContext());
    }
    if (/(giá coin|bitcoin|btc|eth|ethereum|solana|sol|crypto|tiền ảo|bnb)/i.test(userText)) {
      liveContext += "\n" + (await fetchCryptoContext(userText));
    }

    const fullSystemPrompt = `${HARDCODED_CONFIG.systemPrompt}\nTên trợ lý: ${HARDCODED_CONFIG.assistantName}.\nTính cách: ${HARDCODED_CONFIG.personality}\n${liveContext}`;

    state.history.push({ role: "user", text: userText });
    if (state.history.length > HARDCODED_CONFIG.maxHistoryTurns * 2) {
      state.history = state.history.slice(-HARDCODED_CONFIG.maxHistoryTurns * 2);
    }

    const provider = HARDCODED_CONFIG.provider;

    if (provider === "groq") {
      const { apiKey, model } = HARDCODED_CONFIG.groq;
      if (!apiKey || apiKey.includes("DIEN_GROQ")) {
        return "[confused] Bạn chưa điền Groq API Key trong HARDCODED_CONFIG của file app.js.";
      }

      const messages = [
        { role: "system", content: fullSystemPrompt },
        ...state.history.map((item) => ({
          role: item.role === "user" ? "user" : "assistant",
          content: item.text
        }))
      ];

      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model,
          messages,
          temperature: 0.7,
          max_tokens: 450
        })
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error?.message || `Groq HTTP ${res.status}`);
      }
      return data?.choices?.[0]?.message?.content || "[confused] Không có dữ liệu trả về.";
    }

    if (provider === "gemini") {
      return await queryGeminiWithAutoModel(userText, fullSystemPrompt, state.history);
    }

    if (provider === "xiaozhi-ws") {
      return await sendToXiaozhiWs(userText);
    }

    return "[confused] Nhà cung cấp AI chưa được cấu hình đúng.";
  }

  function sendToXiaozhiWs(text) {
    return new Promise((resolve) => {
      const { wsUrl, token, deviceId, clientId } = HARDCODED_CONFIG.xiaozhi;
      try {
        const sep = wsUrl.includes("?") ? "&" : "?";
        const url = `${wsUrl}${sep}device-id=${encodeURIComponent(deviceId)}&client-id=${encodeURIComponent(clientId)}${token ? `&token=${encodeURIComponent(token)}` : ""}`;
        const ws = new WebSocket(url);
        let resolved = false;

        const timer = setTimeout(() => {
          if (!resolved) {
            resolved = true;
            ws.close();
            resolve("[sad] Kết nối Xiaozhi WebSocket bị quá thời gian phản hồi.");
          }
        }, 8000);

        ws.onopen = () => {
          ws.send(JSON.stringify({
            type: "hello",
            version: 1,
            transport: "websocket",
            audio_params: {
              format: "opus",
              sample_rate: 16000,
              channels: 1,
              frame_duration: 60
            }
          }));

          setTimeout(() => {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({
                type: "listen",
                state: "detect",
                text
              }));
            }
          }, 150);
        };

        ws.onmessage = (event) => {
          if (typeof event.data !== "string") return;
          try {
            const msg = JSON.parse(event.data);
            if ((msg.type === "tts" || msg.type === "llm") && msg.text && !resolved) {
              resolved = true;
              clearTimeout(timer);
              ws.close();
              resolve(`[happy] ${msg.text}`);
            }
          } catch {
            // Bỏ qua frame nhị phân hoặc dữ liệu không phải JSON
          }
        };

        ws.onerror = () => {
          if (!resolved) {
            resolved = true;
            clearTimeout(timer);
            resolve("[sad] Không thể kết nối tới máy chủ Xiaozhi WebSocket.");
          }
        };

        ws.onclose = (ev) => {
          if (!resolved) {
            resolved = true;
            clearTimeout(timer);
            resolve(`[sad] Kết nối Xiaozhi đã đóng (mã ${ev.code}).`);
          }
        };
      } catch {
        resolve("[sad] Lỗi khởi tạo WebSocket Xiaozhi.");
      }
    });
  }

  async function handleUserMessage(rawText) {
    const text = (rawText || "").trim();
    if (!text) return;

    if (state.mode === "sleeping") setMode("idle");

    appendMessage("user", text);
    setEmotion(detectUserEmotion(text));
    setMode("thinking");

    try {
      let rawReply = await handleLocalCommands(text);
      if (!rawReply) {
        rawReply = await queryAI(text);
      }

      const { emotion, cleanText } = parseEmotionTag(rawReply);
      if (emotion) setEmotion(emotion);

      state.history.push({ role: "assistant", text: cleanText });

      appendMessage("assistant", cleanText);
      speakText(cleanText);
    } catch (err) {
      console.error(err);
      setEmotion("sad");
      setMode("idle");
      const errMsg = `Xin lỗi, đã có sự cố kết nối: ${err.message}`;
      appendMessage("assistant", errMsg);
    }
  }

  chatFormEl.addEventListener("submit", (e) => {
    e.preventDefault();
    const val = chatInputEl.value;
    chatInputEl.value = "";
    handleUserMessage(val);
  });

  document.getElementById("face-stage").addEventListener("click", () => {
    if (state.mode === "sleeping") {
      setMode("idle");
      setEmotion("happy");
      appendMessage("assistant", "Mình thức dậy rồi đây! Bạn cần gì nào?");
      return;
    }
    const reactions = ["happy", "love", "surprised"];
    const nextEm = reactions[Math.floor(Math.random() * reactions.length)];
    setEmotion(nextEm);
  });

  /**
   * ============================================================================
   * 6. GIAO DIỆN MENU, NHẠC & BẢN ĐỒ LEAFLET + OSRM
   * ============================================================================
   */
  function renderMusicUI(playerState) {
    const titleEl = document.getElementById("track-title");
    const artistEl = document.getElementById("track-artist");
    const playBtn = document.getElementById("btn-play-pause");
    const badgeEl = document.getElementById("nct-mode-badge");
    const listEl = document.getElementById("playlist-list");

    const cur = playerState.currentTrack;
    titleEl.textContent = cur ? cur.title : "Chưa chọn bài hát";
    artistEl.textContent = cur ? cur.artist : "Nhaccuatui";
    playBtn.textContent = playerState.isPlaying ? "⏸" : "▶";
    badgeEl.textContent = playerState.mode === "embed" ? "NCT Embed" : playerState.isPlaying ? "Đang phát" : "Sẵn sàng";

    listEl.innerHTML = "";
    playerState.playlist.forEach((track, idx) => {
      const li = document.createElement("li");
      li.className = `playlist-item ${idx === playerState.currentIndex ? "active" : ""}`;
      li.innerHTML = `<span>${idx + 1}. ${track.title}</span><small>${track.artist || ""}</small>`;
      li.addEventListener("click", () => nctPlayer.playIndex(idx));
      listEl.appendChild(li);
    });
  }

  renderMusicUI({
    isPlaying: false,
    currentIndex: 0,
    currentTrack: HARDCODED_CONFIG.nhaccuatui.defaultPlaylist[0],
    playlist: HARDCODED_CONFIG.nhaccuatui.defaultPlaylist,
    mode: "audio"
  });

  document.getElementById("btn-play-pause").addEventListener("click", () => nctPlayer.togglePlayPause());
  document.getElementById("btn-next").addEventListener("click", () => nctPlayer.next());
  document.getElementById("btn-prev").addEventListener("click", () => nctPlayer.prev());
  document.getElementById("volume-slider").addEventListener("input", (e) => nctPlayer.setVolume(e.target.value));
  document.getElementById("btn-nct-search").addEventListener("click", () => {
    const q = document.getElementById("nct-search-input").value;
    nctPlayer.addAndPlayQuery(q);
  });

  btnMenuEl.addEventListener("click", () => menuDrawerEl.classList.remove("hidden"));
  document.getElementById("btn-close-menu").addEventListener("click", () => menuDrawerEl.classList.add("hidden"));
  document.getElementById("drawer-backdrop").addEventListener("click", () => menuDrawerEl.classList.add("hidden"));

  document.getElementById("btn-toggle-sleep").addEventListener("click", () => {
    setMode(state.mode === "sleeping" ? "idle" : "sleeping");
    menuDrawerEl.classList.add("hidden");
  });

  document.getElementById("btn-toggle-tts").addEventListener("click", (e) => {
    state.ttsEnabled = !state.ttsEnabled;
    if (!state.ttsEnabled) window.speechSynthesis?.cancel();
    e.target.textContent = `🔊 Giọng nói: ${state.ttsEnabled ? "Bật" : "Tắt"}`;
  });

  document.getElementById("btn-fullscreen").addEventListener("click", () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  });

  document.getElementById("btn-clear-chat").addEventListener("click", () => {
    state.history = [];
    chatMessagesEl.innerHTML = `<div class="msg msg-assistant">Đã xóa lịch sử trò chuyện.</div>`;
    menuDrawerEl.classList.add("hidden");
  });

  document.getElementById("btn-admin-unlock").addEventListener("click", () => {
    const panel = document.getElementById("admin-panel");
    if (!panel.classList.contains("hidden")) {
      panel.classList.add("hidden");
      return;
    }
    const pin = prompt("Nhập mã PIN quản trị:");
    if (pin === HARDCODED_CONFIG.adminPin) {
      panel.classList.remove("hidden");
      const activeModel = HARDCODED_CONFIG[HARDCODED_CONFIG.provider]?.model || "N/A";
      document.getElementById("admin-config-summary").textContent =
        `Trợ lý: ${HARDCODED_CONFIG.assistantName}\n` +
        `AI Provider: ${HARDCODED_CONFIG.provider}\n` +
        `Model: ${activeModel}`;
    } else if (pin !== null) {
      alert("Sai mã PIN!");
    }
  });

  async function openMapModal(initialDestination = "") {
    menuDrawerEl.classList.add("hidden");
    mapModalEl.classList.remove("hidden");

    const coords = (await getUserLocation()) || { lat: 10.7769, lon: 106.7009 };

    if (!state.mapInstance) {
      state.mapInstance = L.map("leaflet-map").setView([coords.lat, coords.lon], 14);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap"
      }).addTo(state.mapInstance);
      L.marker([coords.lat, coords.lon]).addTo(state.mapInstance).bindPopup("Vị trí của bạn").openPopup();
    }

    setTimeout(() => state.mapInstance.invalidateSize(), 200);

    if (initialDestination) {
      document.getElementById("map-dest-input").value = initialDestination;
      calculateRoute(initialDestination);
    }
  }

  async function calculateRoute(destinationText) {
    const summaryEl = document.getElementById("route-summary");
    if (!destinationText.trim()) return;

    summaryEl.textContent = "Đang tìm tọa độ & tuyến đường...";
    const origin = (await getUserLocation()) || { lat: 10.7769, lon: 106.7009 };

    try {
      const geoRes = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(destinationText)}&limit=1`
      );
      const geoData = await geoRes.json();
      if (!geoData.length) {
        summaryEl.textContent = "Không tìm thấy địa điểm này.";
        return;
      }

      const destLat = parseFloat(geoData[0].lat);
      const destLon = parseFloat(geoData[0].lon);

      const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${origin.lon},${origin.lat};${destLon},${destLat}?overview=full&geometries=geojson`;
      const routeRes = await fetch(osrmUrl);
      const routeData = await routeRes.json();

      if (!routeData.routes || !routeData.routes.length) {
        summaryEl.textContent = "Không tìm được tuyến đường phù hợp.";
        return;
      }

      const route = routeData.routes[0];
      const km = (route.distance / 1000).toFixed(1);
      const mins = Math.round(route.duration / 60);
      summaryEl.textContent = `Khoảng cách: ${km} km • Thời gian dự kiến: ~${mins} phút`;

      if (state.routeLayer) {
        state.mapInstance.removeLayer(state.routeLayer);
      }

      state.routeLayer = L.geoJSON(route.geometry, {
        style: { color: "#00e5ff", weight: 5 }
      }).addTo(state.mapInstance);

      L.marker([destLat, destLon]).addTo(state.mapInstance).bindPopup(geoData[0].display_name).openPopup();
      state.mapInstance.fitBounds(state.routeLayer.getBounds(), { padding: [30, 30] });
    } catch {
      summaryEl.textContent = "Lỗi khi tải dữ liệu bản đồ.";
    }
  }

  document.getElementById("btn-toggle-map").addEventListener("click", () => openMapModal());
  document.getElementById("btn-close-map").addEventListener("click", () => mapModalEl.classList.add("hidden"));
  document.getElementById("map-backdrop").addEventListener("click", () => mapModalEl.classList.add("hidden"));
  document.getElementById("btn-route").addEventListener("click", () => {
    calculateRoute(document.getElementById("map-dest-input").value);
  });

  document.title = `${HARDCODED_CONFIG.assistantName} - Desk Assistant`;
  document.getElementById("assistant-title-display").textContent = HARDCODED_CONFIG.assistantName;
  requestWakeLock();
})();
