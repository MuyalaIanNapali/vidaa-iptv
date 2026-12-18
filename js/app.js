(function () {
  "use strict";
  // Local copy first (cached by the phone server), then the public playlist.
  const PLAYLIST_URLS = ["playlist/index.m3u", "https://iptv-org.github.io/iptv/index.m3u"];
  // Seconds of video that must be downloaded before it is shown (and after a stall).
  const START_BUFFER = 10;
  // How far behind live to sit, so there is room to download ahead of playback.
  const LIVE_DELAY = 30;
  // Start anyway after this long, so a very slow channel doesn't wait forever.
  const MAX_BUFFER_WAIT = 45000;
  const els = {
    status: document.getElementById("status"),
    categories: document.getElementById("categories"),
    allCount: document.getElementById("allCount"),
    channelList: document.getElementById("channelList"),
    channelCount: document.getElementById("channelCount"),
    categoryTitle: document.getElementById("categoryTitle"),
    categoryEyebrow: document.getElementById("categoryEyebrow"),
    search: document.getElementById("searchInput"),
    video: document.getElementById("video"),
    playerMessage: document.getElementById("playerMessage"),
    playingTitle: document.getElementById("playingTitle"),
    streamState: document.getElementById("streamState"),
    playerPanel: document.getElementById("playerPanel")
  };

  let channels = [];
  let filtered = [];
  let activeCategory = "all";
  let selectedIndex = 0;
  let currentChannel = null;
  let hls = null;

  function setStatus(message) { els.status.textContent = message; }
  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, ch => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[ch]));
  }

  async function fetchChannels() {
    let lastError;
    for (const url of PLAYLIST_URLS) {
      try {
        const response = await fetch(url, { cache: "no-store" });
        if (!response.ok) throw new Error("Playlist request failed: HTTP " + response.status);
        const parsed = M3UParser.parseM3U(await response.text());
        if (!parsed.length) throw new Error("No valid HTTP stream entries were found.");
        return parsed;
      } catch (error) {
        console.warn("Playlist source failed:", url, error);
        lastError = error;
      }
    }
    throw lastError;
  }

  async function loadPlaylist() {
    setStatus("Loading playlist…");
    els.channelList.innerHTML = '<div class="empty-state">Downloading the iptv-org playlist…</div>';
    try {
      channels = await fetchChannels();
      buildCategories();
      applyFilters();
      setStatus(channels.length.toLocaleString() + " channels loaded");
    } catch (error) {
      console.error(error);
      setStatus("Playlist could not load");
      els.channelList.innerHTML = '<div class="empty-state">Could not load the playlist.<br><br>' +
        escapeHtml(error.message) +
        '<br><br>Check the TV internet connection, date/time and whether the TV browser permits this request.</div>';
    }
  }

  function buildCategories() {
    const counts = new Map();
    channels.forEach(ch => counts.set(ch.group, (counts.get(ch.group) || 0) + 1));
    const groups = [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    els.allCount.textContent = channels.length.toLocaleString();
    els.categories.innerHTML = '<button class="category active" data-category="all">All channels <span>' +
      channels.length.toLocaleString() + '</span></button>';
    groups.forEach(([group, count]) => {
      const button = document.createElement("button");
      button.className = "category";
      button.dataset.category = group;
      button.innerHTML = '<span class="category-name">' + escapeHtml(group) +
        '</span><span>' + count.toLocaleString() + '</span>';
      els.categories.appendChild(button);
    });
    els.categories.querySelectorAll(".category").forEach(button => {
      button.addEventListener("click", () => {
        activeCategory = button.dataset.category;
        selectedIndex = 0;
        updateActiveCategory();
        applyFilters();
      });
    });
  }

  function updateActiveCategory() {
    els.categories.querySelectorAll(".category").forEach(button =>
      button.classList.toggle("active", button.dataset.category === activeCategory));
    const active = els.categories.querySelector(".category.active");
    const label = active ? active.querySelector(".category-name")?.textContent || "All channels" : "All channels";
    els.categoryTitle.textContent = label;
    els.categoryEyebrow.textContent = "LIVE TELEVISION";
  }

  function applyFilters() {
    const query = els.search.value.trim().toLowerCase();
    filtered = channels.filter(ch => {
      const categoryMatch = activeCategory === "all" || ch.group === activeCategory;
      const searchMatch = !query || (ch.name + " " + ch.group + " " + ch.tvgId).toLowerCase().includes(query);
      return categoryMatch && searchMatch;
    });
    selectedIndex = Math.max(0, Math.min(selectedIndex, filtered.length - 1));
    renderChannels();
  }

  function renderChannels() {
    els.channelCount.textContent = filtered.length.toLocaleString() + " channels";
    if (!filtered.length) {
      els.channelList.innerHTML = '<div class="empty-state">No channels match your search.</div>';
      return;
    }
    renderedCount = 0;
    selectedNode = null;
    els.channelList.replaceChildren(listEnd);
    els.channelList.scrollTop = 0;
    renderMore(selectedIndex + 1);
    updateSelectedStyle();
    if (selectedNode && selectedNode.scrollIntoView) selectedNode.scrollIntoView({ block: "nearest" });
  }

  // Rows are added in batches as the list is scrolled: thousands at once stall a TV browser.
  const ROW_BATCH = 60;
  let renderedCount = 0;
  let selectedNode = null;
  const listEnd = document.createElement("div");
  listEnd.style.cssText = "flex:0 0 1px";
  const listObserver = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.isIntersecting)) renderMore(renderedCount + 1);
  }, { rootMargin: "400px" });

  function renderMore(minimum) {
    if (renderedCount >= filtered.length) return;
    const end = Math.min(filtered.length, Math.max(minimum, renderedCount) + ROW_BATCH);
    const fragment = document.createDocumentFragment();
    for (let index = renderedCount; index < end; index++) {
      const channel = filtered[index];
      const button = document.createElement("button");
      button.className = "channel" + (index === selectedIndex ? " selected" : "");
      button.type = "button";
      button.setAttribute("role", "option");
      button.setAttribute("aria-selected", index === selectedIndex ? "true" : "false");
      const logo = channel.logo
        ? '<img class="channel-logo" src="' + escapeHtml(channel.logo) + '" alt="" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement(\'span\'),{className:\'logo-fallback\',textContent:\'TV\'}))">'
        : '<span class="logo-fallback">TV</span>';
      button.innerHTML = logo + '<span class="channel-meta"><span class="channel-name">' +
        escapeHtml(channel.name) + '</span><span class="channel-group">' +
        escapeHtml(channel.group) + '</span></span><span class="channel-arrow">›</span>';
      button.addEventListener("mouseenter", () => { selectedIndex = index; updateSelectedStyle(); });
      button.addEventListener("click", () => playChannel(channel));
      fragment.appendChild(button);
    }
    renderedCount = end;
    els.channelList.insertBefore(fragment, listEnd);
    // Re-observing reports again if the end of the list is still in view.
    listObserver.unobserve(listEnd);
    listObserver.observe(listEnd);
  }

  function updateSelectedStyle() {
    if (selectedNode) {
      selectedNode.classList.remove("selected");
      selectedNode.setAttribute("aria-selected", "false");
    }
    selectedNode = selectedIndex < renderedCount ? els.channelList.children[selectedIndex] : null;
    if (selectedNode) {
      selectedNode.classList.add("selected");
      selectedNode.setAttribute("aria-selected", "true");
    }
  }

  let playbackTimer = null;
  let playbackAttempt = 0;

  const diagnosticText = document.getElementById("diagnosticText");
  const retryButton = document.getElementById("retryBtn");

  function setDiagnostic(lines) {
    if (diagnosticText) diagnosticText.textContent = lines.join("\n");
  }

  let gateTimer = null;
  let gating = false;
  let hasStarted = false;

  // The downloaded stretch of video at the play position (allowing a tiny gap just ahead).
  function nextBufferedRange() {
    const v = els.video, t = v.currentTime, b = v.buffered;
    for (let i = 0; i < b.length; i++) {
      if (b.start(i) <= t + 1 && b.end(i) > t) return { start: Math.max(t, b.start(i)), end: b.end(i) };
    }
    return null;
  }

  // Seconds of continuous video downloaded ahead of where playback will continue.
  function bufferedAhead() {
    const range = nextBufferedRange();
    return range ? range.end - range.start : 0;
  }

  function stopGate() {
    if (gateTimer) { clearInterval(gateTimer); gateTimer = null; }
    gating = false;
  }

  function startPlay(attempt) {
    const playResult = els.video.play();
    if (playResult && typeof playResult.catch === "function") {
      playResult.catch(error => {
        if (attempt !== playbackAttempt || (error && error.name === "AbortError")) return;
        failPlayback("Tap Play to start", [
          "The stream loaded, but the browser did not start playback.",
          "Play() error: " + (error.message || error.name || String(error)),
          "This may be an autoplay restriction. Use the video Play control."
        ]);
      });
    }
  }

  // Hold the video paused until START_BUFFER seconds are downloaded, then play.
  function waitForBuffer(attempt, label) {
    stopGate();
    gating = true;
    els.video.pause();
    const startedAt = Date.now();
    const check = () => {
      if (attempt !== playbackAttempt) { stopGate(); return; }
      const v = els.video;
      const ahead = bufferedAhead();
      const b = v.buffered;
      // Recorded (non-live) video that is fully downloaded can start with less.
      const live = hls ? hls.levels.some(l => l.details && l.details.live) : !isFinite(v.duration);
      const atEnd = !live && isFinite(v.duration) && b.length > 0 && b.end(b.length - 1) >= v.duration - 0.5;
      if (ahead >= START_BUFFER || (atEnd && ahead > 0) || Date.now() - startedAt >= MAX_BUFFER_WAIT) {
        stopGate();
        // Move to the downloaded video if the play position is before it.
        const range = nextBufferedRange();
        if (range && range.start > v.currentTime) v.currentTime = range.start + 0.05;
        startPlay(attempt);
        return;
      }
      els.streamState.textContent = label + " " + Math.floor(ahead) + " / " + START_BUFFER + " s…";
    };
    gateTimer = setInterval(check, 250);
    check();
  }

  function clearPlaybackTimer() {
    if (playbackTimer) {
      clearTimeout(playbackTimer);
      playbackTimer = null;
    }
  }

  function mediaErrorDescription(error) {
    if (!error) return "No MediaError reported by the browser.";
    const names = {
      1: "MEDIA_ERR_ABORTED – playback was aborted.",
      2: "MEDIA_ERR_NETWORK – network error while fetching media.",
      3: "MEDIA_ERR_DECODE – media could not be decoded.",
      4: "MEDIA_ERR_SRC_NOT_SUPPORTED – source or media format is unsupported."
    };
    return (names[error.code] || "Unknown media error.") +
      " Code: " + error.code +
      (error.message ? " Message: " + error.message : "");
  }

  function describeHlsError(data) {
    const response = data && data.response ? data.response : {};
    const details = [
      "HLS.js error",
      "Type: " + (data.type || "unknown"),
      "Details: " + (data.details || "unknown"),
      "Fatal: " + Boolean(data.fatal),
      response.code ? "HTTP status: " + response.code : "HTTP status: not supplied",
      data.reason ? "Reason: " + data.reason : "",
      data.url ? "URL: " + data.url : "",
      data.error && data.error.message ? "Message: " + data.error.message : ""
    ].filter(Boolean);
    return details;
  }

  function stopPlayback() {
    clearPlaybackTimer();
    stopGate();
    playbackAttempt++;
    if (hls) { hls.destroy(); hls = null; }
    els.video.pause();
    els.video.removeAttribute("src");
    els.video.load();
    currentChannel = null;
    els.playingTitle.textContent = "Select a channel";
    els.streamState.textContent = "No stream selected";
    els.playerMessage.classList.remove("hidden");
    retryButton.disabled = true;
    setDiagnostic(["No channel selected."]);
  }

  function failPlayback(message, details) {
    clearPlaybackTimer();
    els.streamState.textContent = message;
    els.playerMessage.classList.remove("hidden");
    retryButton.disabled = !currentChannel;
    setDiagnostic(details);
  }

  async function playChannel(channel) {
    currentChannel = channel;
    const attempt = ++playbackAttempt;
    clearPlaybackTimer();
    stopGate();
    hasStarted = false;
    els.playingTitle.textContent = channel.name;
    els.streamState.textContent = "Connecting…";
    els.playerMessage.classList.add("hidden");
    retryButton.disabled = false;

    if (hls) { hls.destroy(); hls = null; }
    els.video.pause();
    els.video.removeAttribute("src");
    els.video.load();

    const url = channel.url;
    const isHls = /\.m3u8(?:$|[?#])/i.test(url) || /m3u8/i.test(url);
    const canUseHlsJs = isHls && window.Hls && Hls.isSupported();

    setDiagnostic([
      "Channel: " + channel.name,
      "Group: " + channel.group,
      "Detected URL format: " + (isHls ? "HLS (.m3u8)" : "Direct/unknown media URL"),
      "Playback path: " + (canUseHlsJs ? "HLS.js (Media Source Extensions)" : "Native HTML5 video"),
      "URL: " + url,
      "Waiting for playback…"
    ]);

    playbackTimer = setTimeout(() => {
      if (attempt !== playbackAttempt || !currentChannel) return;
      failPlayback("Timed out – stream did not start", [
        "Playback timeout: no 'playing' event was received within 60 seconds.",
        "Channel: " + channel.name,
        "Format: " + (isHls ? "HLS (.m3u8)" : "Direct/unknown"),
        "Video networkState: " + els.video.networkState,
        "Video readyState: " + els.video.readyState,
        "Possible causes: stream server not responding, CORS/network restriction, unsupported format, or stream unavailable.",
        "URL: " + url
      ]);
    }, 60000);

    try {
      if (canUseHlsJs) {
        hls = new Hls({
          enableWorker: true,
          lowLatencyMode: false,
          // Start on the smallest quality so video appears quickly, then step up.
          startLevel: 0,
          capLevelToPlayerSize: true,
          // Sit behind live so there is video to download ahead, and never
          // speed up or jump forward to catch up (that would use up the reserve).
          liveSyncDuration: LIVE_DELAY,
          liveMaxLatencyDuration: LIVE_DELAY * 4,
          maxLiveSyncPlaybackRate: 1,
          // Keep downloading ahead while playing.
          maxBufferLength: 60,
          maxMaxBufferLength: 90,
          // Pick qualities the connection can sustain with room to spare.
          abrBandWidthFactor: 0.7,
          abrBandWidthUpFactor: 0.5,
          maxBufferSize: 30 * 1000 * 1000,
          backBufferLength: 15,
          manifestLoadingTimeOut: 15000,
          levelLoadingTimeOut: 15000,
          fragLoadingTimeOut: 60000,
          manifestLoadingMaxRetry: 2,
          levelLoadingMaxRetry: 4,
          fragLoadingMaxRetry: 4
        });

        hls.on(Hls.Events.MANIFEST_LOADING, () => {
          if (attempt === playbackAttempt) els.streamState.textContent = "Loading HLS manifest…";
        });
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          if (attempt !== playbackAttempt) return;
          waitForBuffer(attempt, "Buffering");
        });
        let networkRetries = 0;
        hls.on(Hls.Events.FRAG_LOADED, () => {
          if (networkRetries && attempt === playbackAttempt) {
            networkRetries = 0;
            els.streamState.textContent = gating ? els.streamState.textContent : "Playing";
          }
        });
        hls.on(Hls.Events.ERROR, (_event, data) => {
          if (attempt !== playbackAttempt) return;
          const details = describeHlsError(data);
          console.warn("HLS playback error:", data);
          // Internet dropped: keep playing the reserve and keep retrying instead of giving up.
          if (data.fatal && data.type === Hls.ErrorTypes.NETWORK_ERROR && networkRetries < 40) {
            networkRetries++;
            els.streamState.textContent = "Connection lost – retrying (" + networkRetries + ")…";
            setDiagnostic(details.concat(["Network error; retrying in 3 s while buffered video plays."]));
            setTimeout(() => { if (attempt === playbackAttempt && hls) hls.startLoad(els.video.currentTime); }, 3000);
            return;
          }
          if (data.fatal) {
            failPlayback("Stream error: " + (data.details || data.type || "HLS failure"), details);
          } else {
            setDiagnostic(details.concat(["Non-fatal HLS warning; playback may recover."]));
          }
        });

        hls.loadSource(url);
        hls.attachMedia(els.video);
      } else {
        // Native HLS or direct file playback. Browser/TV decides supported formats.
        els.video.preload = "auto";
        els.video.src = url;
        els.video.load();
        waitForBuffer(attempt, "Buffering");
      }
      els.playerPanel.scrollIntoView({ block: "nearest", behavior: "smooth" });
    } catch (error) {
      console.error(error);
      failPlayback("Unable to start playback", [
        "JavaScript exception: " + (error.message || String(error)),
        "URL: " + url
      ]);
    }
  }

  function moveSelection(delta) {
    if (!filtered.length) return;
    selectedIndex = Math.max(0, Math.min(filtered.length - 1, selectedIndex + delta));
    if (selectedIndex >= renderedCount) renderMore(selectedIndex + 1);
    updateSelectedStyle();
    if (selectedNode) selectedNode.scrollIntoView({ block: "nearest" });
  }

  document.addEventListener("keydown", event => {
    const tag = document.activeElement && document.activeElement.tagName;
    const typing = tag === "INPUT" || tag === "TEXTAREA";
    if (event.key === "Escape" || event.key === "Backspace") {
      if (document.activeElement === els.search && els.search.value) {
        els.search.value = ""; applyFilters(); event.preventDefault();
      } else if (currentChannel) {
        stopPlayback(); event.preventDefault();
      }
      return;
    }
    if (typing) return;
    if (event.key === "ArrowDown") { moveSelection(1); event.preventDefault(); }
    else if (event.key === "ArrowUp") { moveSelection(-1); event.preventDefault(); }
    else if (event.key === "Enter" || event.key === "OK") {
      if (filtered[selectedIndex]) playChannel(filtered[selectedIndex]);
      event.preventDefault();
    } else if (event.key === "f" || event.key === "F") {
      toggleFullscreen(); event.preventDefault();
    }
  });

  function toggleFullscreen() {
    const target = els.video;
    if (document.fullscreenElement) {
      if (document.exitFullscreen) document.exitFullscreen();
    } else if (target.requestFullscreen) {
      target.requestFullscreen().catch(() => {});
    } else if (target.webkitEnterFullscreen) {
      target.webkitEnterFullscreen();
    } else {
      els.streamState.textContent = "Full screen is not supported by this browser";
    }
  }

  els.search.addEventListener("input", () => { selectedIndex = 0; applyFilters(); });
  document.getElementById("reloadBtn").addEventListener("click", loadPlaylist);
  document.getElementById("fullscreenBtn").addEventListener("click", toggleFullscreen);
  document.getElementById("closePlayerBtn").addEventListener("click", stopPlayback);
  retryButton.addEventListener("click", () => {
    if (currentChannel) playChannel(currentChannel);
  });
  els.video.addEventListener("playing", () => {
    clearPlaybackTimer();
    stopGate();
    hasStarted = true;
    els.streamState.textContent = "Playing";
    retryButton.disabled = false;
    setDiagnostic([
      "Playback started successfully.",
      "Channel: " + (currentChannel ? currentChannel.name : "unknown"),
      "Current time: " + els.video.currentTime.toFixed(1) + " seconds",
      "Buffered ahead: " + bufferedAhead().toFixed(1) + " seconds",
      hls ? "Measured speed: " + (hls.bandwidthEstimate / 1e6).toFixed(1) + " Mbps" : "",
      hls ? "Qualities offered: " + hls.levels.map(l => (l.height || "?") + "p").join(", ") : "",
      "Video dimensions: " + els.video.videoWidth + " × " + els.video.videoHeight,
      "Network state: " + els.video.networkState,
      "Ready state: " + els.video.readyState
    ].filter(Boolean));
  });
  // Ran out of video: refill the reserve before resuming instead of stuttering.
  els.video.addEventListener("waiting", () => {
    if (currentChannel && hasStarted && !gating) waitForBuffer(playbackAttempt, "Rebuffering");
    else if (!gating) els.streamState.textContent = "Buffering…";
  });
  els.video.addEventListener("error", () => {
    if (!currentChannel) return;
    const error = els.video.error;
    failPlayback("Native video error", [
      "Browser video error: " + mediaErrorDescription(error),
      "Video networkState: " + els.video.networkState,
      "Video readyState: " + els.video.readyState,
      "Channel: " + currentChannel.name,
      "URL: " + currentChannel.url,
      "Note: browsers often hide the underlying HTTP/CORS reason from JavaScript."
    ]);
  });

  loadPlaylist();
})();
