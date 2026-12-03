/* 起動 */
(function (g) {
  'use strict';
  const UI = g.UI;
  UI.init();

  function start(hanchan, sanma) {
    g.Sound.init();
    g.Sound.enabled = document.getElementById('opt-sfx').checked;
    g.Sound.voice = document.getElementById('opt-voice').checked;
    UI.speed = document.getElementById('opt-fast').checked ? 0.5 : 1;
    UI.noCalls = document.getElementById('opt-nocall').checked;
    UI.syncToggles();
    g.Sound.myVoice = (document.querySelector('input[name="myvoice"]:checked') || {}).value || 'kawaii';
    g.Sound.loadVoices();
    const title = document.getElementById('title');
    title.classList.add('out');
    document.body.classList.add('playing');
    setTimeout(() => title.remove(), 600);
    const game = new g.Game(UI, { hanchan, sanma });
    g.currentGame = game;
    game.run().catch((e) => {
      console.error(e);
      UI.toast('エラー: ' + e.message);
    });
  }

  const fs = document.getElementById('fsbtn');
  const de = document.documentElement;
  if (!de.requestFullscreen && !de.webkitRequestFullscreen) {
    fs.style.display = 'none';
    document.getElementById('toggles').style.right = '8px';
  }
  fs.addEventListener('click', () => {
    if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    else (de.requestFullscreen || de.webkitRequestFullscreen).call(de);
  });

  // 声の試聴
  document.querySelectorAll('input[name="myvoice"]').forEach((r) => {
    r.addEventListener('change', () => {
      g.Sound.myVoice = r.value;
      g.Sound.line(0, 'ron');
    });
  });

  document.querySelectorAll('#title .tbtn').forEach((b) => {
    b.addEventListener('click', () => start(b.dataset.mode === 'hanchan', !!b.dataset.sanma));
  });

  // テスト用: ?demo=dopa|atomic|tsumo|ron で演出だけ確認
  const demo = new URLSearchParams(location.search).get('demo');
  if (demo) {
    document.getElementById('title').remove();
    const fake = {
      players: [0, 1, 2, 3].map((i) => ({ idx: i, name: ['あなた', 'ドパ美', 'ネオン丸', 'ギガ太'][i], score: 25000, hand: [], melds: [], discards: [], discardTypes: new Set() })),
      doraInd: [100], uraInd: [], wall: new Array(60), honba: 0, sticks: 0, dealer: 0, current: 0, lastDiscard: null,
      seatWind: (i) => i, roundLabel: () => '東1局', isFuriten: () => false,
    };
    fake.players[0].hand = [4, 9, 13, 17, 41, 45, 49, 80, 84, 88, 120, 121, 124];
    fake.players[0].justDrew = 13;
    fake.players[1].discards = [{ id: 60 }, { id: 70, riichi: true }];
    UI.render(fake);
    document.body.addEventListener('click', async () => {
      g.Sound.init();
      const el = document.querySelector('#myhand .tile.drawn');
      if (demo === 'dopa') await g.FX.dopa(13, el, 'カンチャン');
      if (demo === 'atomic') await g.FX.atomic(UI.lastPondEl(1), false, 'ドパ美');
      if (demo === 'tsumo') await g.FX.tsumoStar(13, el.getBoundingClientRect(), { big: true });
      if (demo === 'ron') await g.FX.ron(UI.lastPondEl(1), UI.seatHandRect(0), 70, { big: true });
    }, { once: true });
  }
})(window);
