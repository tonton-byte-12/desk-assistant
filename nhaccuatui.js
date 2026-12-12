/**
 * Module xử lý nhạc từ Nhaccuatui (nhaccuatui.com)
 * Kiến trúc modular: Hỗ trợ Link trực tiếp, ID bài hát NCT, Proxy tùy chọn, và Fallback Embed Player.
 */
class NhacCuaTuiPlayer {
  constructor(options = {}) {
    this.audio = options.audioElement;
    this.playlist = Array.isArray(options.defaultTracks) ? [...options.defaultTracks] : [];
    this.corsProxyUrl = options.corsProxyUrl || ""; // Tùy chọn: VD "https://your-worker.workers.dev/?url="
    this.onStateChange = options.onStateChange || (() => {});
    this.onNotice = options.onNotice || (() => {});

    this.currentIndex = 0;
    this.isPlaying = false;
    this.wasPlayingBeforeInterrupt = false;
    this.currentMode = "audio"; // "audio" | "embed"

    this._bindAudioEvents();
  }

  _bindAudioEvents() {
    if (!this.audio) return;

    this.audio.addEventListener("play", () => {
      this.isPlaying = true;
      this._emitState();
    });

    this.audio.addEventListener("pause", () => {
      this.isPlaying = false;
      this._emitState();
    });

    this.audio.addEventListener("ended", () => {
      this.next();
    });

    this.audio.addEventListener("error", () => {
      const track = this.getCurrentTrack();
      if (track && track.nctUrl) {
        this.onNotice("Không thể phát trực tiếp file audio (do CORS/bản quyền NCT). Đã chuyển sang trình nhúng Nhaccuatui.");
        this._fallbackToNctEmbed(track);
      } else {
        this.onNotice("Lỗi luồng phát âm thanh. Đang chuyển bài tiếp theo...");
        setTimeout(() => this.next(), 1500);
      }
    });
  }

  _emitState() {
    this.onStateChange({
      isPlaying: this.isPlaying,
      currentIndex: this.currentIndex,
      currentTrack: this.getCurrentTrack(),
      playlist: this.playlist,
      mode: this.currentMode
    });
  }

  getCurrentTrack() {
    return this.playlist[this.currentIndex] || null;
  }

  /**
   * Trích xuất Key/ID bài hát từ link nhaccuatui.com
   * Ví dụ: https://www.nhaccuatui.com/bai-hat/ten-bai-hat.AbCdEf123456.html -> AbCdEf123456
   */
  extractNctSongKey(urlOrId) {
    if (!urlOrId) return null;
    const clean = urlOrId.trim();
    if (/^[a-zA-Z0-9]{10,16}$/.test(clean)) return clean;

    const match = clean.match(/nhaccuatui\.com\/bai-hat\/[^.]+\.([a-zA-Z0-9]+)\.html/i);
    if (match && match[1]) return match[1];

    const keyParam = clean.match(/[?&]key=([a-zA-Z0-9]+)/i);
    if (keyParam && keyParam[1]) return keyParam[1];

    return null;
  }

  /**
   * Thử lấy link stream MP3 từ trang Nhaccuatui thông qua Proxy (nếu có)
   */
  async resolveStreamFromNct(nctUrl) {
    const songKey = this.extractNctSongKey(nctUrl);
    if (!songKey) return null;

    // Nếu người dùng có cấu hình CORS Proxy riêng
    if (this.corsProxyUrl) {
      try {
        const target = `${this.corsProxyUrl}${encodeURIComponent(nctUrl)}`;
        const res = await fetch(target);
        const html = await res.text();
        // Tìm URL mp3/m4a trong mã nguồn hoặc XML config của NCT
        const streamMatch = html.match(/https?:\/\/[^"'\s<>]+\.(mp3|m4a)(\?[^"'\s<>]*)?/i);
        if (streamMatch && streamMatch[0]) {
          return streamMatch[0];
        }
      } catch (err) {
        console.warn("[NCT] Lỗi qua proxy:", err);
      }
    }

    return null;
  }

  /**
   * Chuyển sang phát bằng Widget Embed chính thức của Nhaccuatui khi không lấy được file MP3 thô
   */
  _fallbackToNctEmbed(track) {
    const container = document.getElementById("nct-embed-container");
    if (!container) return;

    const songKey = this.extractNctSongKey(track.nctUrl || track.id || "");
    if (!songKey) {
      this.onNotice("Không nhận diện được mã bài hát Nhaccuatui hợp lệ.");
      return;
    }

    this.audio.pause();
    this.currentMode = "embed";
    this.isPlaying = true;
    container.classList.remove("hidden");
    container.innerHTML = `
      <iframe 
        src="https://www.nhaccuatui.com/mh/auto/${songKey}" 
        allow="autoplay; encrypted-media" 
        allowfullscreen>
      </iframe>
    `;
    this._emitState();
  }

  _clearEmbed() {
    const container = document.getElementById("nct-embed-container");
    if (container) {
      container.innerHTML = "";
      container.classList.add("hidden");
    }
    this.currentMode = "audio";
  }

  async playIndex(index) {
    if (!this.playlist.length) {
      this.onNotice("Danh sách nhạc đang trống.");
      return;
    }

    if (index < 0) index = this.playlist.length - 1;
    if (index >= this.playlist.length) index = 0;

    this.currentIndex = index;
    const track = this.getCurrentTrack();
    this.onNotice("");
    this._clearEmbed();

    // 1. Nếu có sẵn directUrl (link mp3/stream trực tiếp)
    if (track.directUrl) {
      this.audio.src = track.directUrl;
      try {
        await this.audio.play();
        return;
      } catch (e) {
        console.warn("[NCT] Không thể autoplay directUrl:", e);
      }
    }

    // 2. Nếu có nctUrl, thử phân giải qua proxy trước, nếu không được thì dùng NCT Embed
    if (track.nctUrl) {
      this.onNotice("Đang kết nối Nhaccuatui...");
      const resolvedUrl = await this.resolveStreamFromNct(track.nctUrl);
      if (resolvedUrl) {
        this.onNotice("");
        this.audio.src = resolvedUrl;
        await this.audio.play();
      } else {
        this.onNotice("Phát qua trình nhúng Nhaccuatui (do trình duyệt giới hạn CORS trực tiếp).");
        this._fallbackToNctEmbed(track);
      }
      return;
    }

    this.onNotice("Bài hát này thiếu đường dẫn phát hợp lệ.");
  }

  togglePlayPause() {
    if (this.currentMode === "embed") {
      this._clearEmbed();
      this.isPlaying = false;
      this._emitState();
      return;
    }

    if (!this.audio.src && this.playlist.length > 0) {
      this.playIndex(this.currentIndex);
      return;
    }

    if (this.audio.paused) {
      this.audio.play().catch(() => this.playIndex(this.currentIndex));
    } else {
      this.audio.pause();
    }
  }

  next() {
    this.playIndex(this.currentIndex + 1);
  }

  prev() {
    this.playIndex(this.currentIndex - 1);
  }

  setVolume(val) {
    if (this.audio) {
      this.audio.volume = Math.max(0, Math.min(1, Number(val)));
    }
  }

  /**
   * Thêm bài hát từ link Nhaccuatui hoặc từ khóa tìm kiếm
   */
  async addAndPlayQuery(query) {
    const clean = (query || "").trim();
    if (!clean) return;

    // Nếu người dùng dán link nhaccuatui.com hoặc mã bài hát
    const key = this.extractNctSongKey(clean);
    if (key || clean.includes("nhaccuatui.com")) {
      const newTrack = {
        title: `Bài hát Nhaccuatui (${key || "Link"})`,
        artist: "Nhaccuatui.com",
        nctUrl: clean.startsWith("http") ? clean : `https://www.nhaccuatui.com/bai-hat/song.${key}.html`
      };
      this.playlist.unshift(newTrack);
      await this.playIndex(0);
      return;
    }

    // Tìm trong playlist có sẵn trước
    const foundIdx = this.playlist.findIndex(
      (t) =>
        t.title.toLowerCase().includes(clean.toLowerCase()) ||
        (t.artist && t.artist.toLowerCase().includes(clean.toLowerCase()))
    );

    if (foundIdx !== -1) {
      await this.playIndex(foundIdx);
      return;
    }

    // Nếu không có trong danh sách sẵn, mở trang tìm kiếm Nhaccuatui trong tab mới và thông báo
    const searchUrl = `https://www.nhaccuatui.com/tim-kiem?q=${encodeURIComponent(clean)}`;
    this.onNotice(`Không có sẵn "${clean}" trong danh sách. Bạn có thể dán link bài hát từ Nhaccuatui vào đây để phát.`);
    window.open(searchUrl, "_blank", "noopener");
  }

  /**
   * Tạm dừng nhạc khi trợ lý nghe Mic hoặc đang đọc TTS
   */
  pauseForVoice() {
    if (this.isPlaying && this.currentMode === "audio" && !this.audio.paused) {
      this.wasPlayingBeforeInterrupt = true;
      this.audio.pause();
    }
  }

  /**
   * Tiếp tục phát nhạc sau khi trợ lý nói xong
   */
  resumeAfterVoice() {
    if (this.wasPlayingBeforeInterrupt && this.currentMode === "audio") {
      this.wasPlayingBeforeInterrupt = false;
      this.audio.play().catch(() => {});
    }
  }
}

window.NhacCuaTuiPlayer = NhacCuaTuiPlayer;
