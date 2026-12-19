if (!window.teamDiff && window.__TAURI__?.core?.invoke) {
  const invoke = window.__TAURI__.core.invoke;
  window.teamDiff = {
    getRanks: () => invoke('get_ranks_cmd'),
    recognizeImage: (imageDataUrl) => invoke('ocr_recognize_cmd', { imageDataUrl }),
    recognizeRankAnchors: ({ rankStrips, scale }) =>
      invoke('ocr_recognize_rank_anchors_cmd', { rankStrips, scale }),
    recognizeNames: (nameDataUrls) => invoke('ocr_recognize_names_cmd', { nameDataUrls }),
    generateMatchups: (players) => invoke('generate_matchups_cmd', { players }),
    copyChat: (result) => invoke('copy_chat_cmd', { result }),
  };
}
