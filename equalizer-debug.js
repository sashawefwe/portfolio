// Temporary visual editor. Enable with ?equalizer-debug=1.
if (new URLSearchParams(window.location.search).get('equalizer-debug') === '1') {
  window.createEqualizerDebug = (player, onChange, envelopeSettings, advanceEnvelope, sampleInputs) => {
    const equalizer = player.querySelector('.home-player__equalizer');
    const settings = {
      count: 6, width: 2.125, gap: 1.5, radius: 4,
      minHeight: 2.125, maxHeight: 30, speed: 1, smoothing: 0, sync: 0,
      ...envelopeSettings
    };
    const fields = [
      ['count', 'Количество полосок', 2, 9, 1],
      ['width', 'Ширина, px', .5, 4, .125],
      ['gap', 'Расстояние, px', 0, 4, .125],
      ['radius', 'Скругление, px', 0, 4, .125],
      ['minHeight', 'Минимальная высота = ширине, px', .5, 4, .125],
      ['maxHeight', 'Максимальная высота, px', 4, 30, .1],
      ['speed', 'Скорость, ×', .25, 3, .05],
      ['smoothing', 'Плавность, мс', 0, 350, 5],
      ['sync', 'Синхронность, %', 0, 100, 1],
      ['noiseGate', 'Порог чувствительности (noise gate)', 0, .95, .01],
      ['attack', 'Нарастание (attack), мс', 0, 150, 5],
      ['release', 'Затухание (release), мс', 0, 250, 5]
    ];
    const panel = document.createElement('aside');
    panel.className = 'equalizer-debug';
    panel.setAttribute('aria-label', 'Настройка эквалайзера');
    panel.innerHTML = '<h2>Эквалайзер</h2><p>Размеры при ширине плеера 250 px</p>';
    const controls = new Map();
    let frozen = false;
    let phase = 0;
    let current = Array.from({ length: settings.count }, () => 0);
    let bars = [...equalizer.children];

    const style = document.createElement('style');
    style.textContent = `
      .equalizer-debug { position: fixed; z-index: 10000; right: 16px; bottom: 16px; width: min(310px, calc(100vw - 32px)); max-height: calc(100vh - 32px); overflow: auto; padding: 16px; border: 1px solid #d6d6d6; border-radius: 12px; background: #fff; color: #333; font: 13px/1.4 Arial, sans-serif; box-shadow: 0 4px 20px #0002; }
      .equalizer-debug h2 { margin: 0 0 4px; font-size: 19px; }
      .equalizer-debug p { margin: 0 0 12px; color: #777; }
      .equalizer-debug label { display: grid; grid-template-columns: 1fr auto; gap: 1px 8px; margin: 8px 0; }
      .equalizer-debug input { grid-column: 1 / -1; width: 100%; margin: 0; accent-color: #555; }
      .equalizer-debug button { margin: 5px 4px 0 0; padding: 6px 10px; border: 1px solid #bbb; border-radius: 5px; background: #f2f2f2; color: #333; cursor: pointer; font: inherit; }
      .home-player.is-equalizer-debug .home-player__equalizer { display: flex !important; align-items: center; zoom: calc(1 / var(--outside-work-scale, 1)); gap: round(nearest, calc(var(--debug-gap) * var(--equalizer-geometry-scale)), var(--equalizer-device-pixel, 1px)); height: calc(var(--debug-height) * var(--equalizer-scale)); }
      .home-player.is-equalizer-debug :is(.home-player__play, .home-player__pause) { display: none !important; }
      .home-player.is-equalizer-debug .home-player__equalizer i { flex: none; --equalizer-base-bar-width: round(nearest, calc(var(--debug-width) * var(--player-size-scale, 1)), var(--equalizer-device-pixel, 1px)); width: var(--equalizer-bar-width); border-radius: calc(var(--debug-radius) * var(--equalizer-geometry-scale)); height: calc(var(--equalizer-bar-width) + (100% - var(--equalizer-bar-width)) * var(--bar-level, 0)); }
    `;
    document.head.append(style);
    document.body.append(panel);
    player.classList.add('is-equalizer-debug');

    function interpolate(values, index, count) {
      const at = index * (values.length - 1) / Math.max(1, count - 1);
      const left = Math.floor(at);
      return values[left] + (values[Math.min(left + 1, values.length - 1)] - values[left]) * (at - left);
    }

    function applyGeometry() {
      const cqw = value => `${value / 2.5}cqw`;
      player.style.setProperty('--debug-width', `${settings.width}px`);
      player.style.setProperty('--debug-gap', `${settings.gap}px`);
      player.style.setProperty('--debug-radius', `${settings.radius}px`);
      player.style.setProperty('--debug-height', `calc(${cqw(settings.maxHeight)} * var(--outside-work-scale, 1))`);
      if (bars.length !== settings.count) {
        current = Array.from({ length: settings.count }, (_, index) => interpolate(current, index, settings.count));
        while (bars.length > settings.count) bars.pop().remove();
        while (bars.length < settings.count) {
          const bar = document.createElement('i');
          equalizer.append(bar);
          bars.push(bar);
        }
      }
      bars.forEach((bar, index) => bar.style.setProperty('--bar-level', current[index]));
    }

    function updateControls() {
      for (const [key, { input, output }] of controls) {
        input.value = settings[key];
        output.textContent = Number(settings[key].toFixed(3));
      }
    }

    for (const [key, label, min, max, step] of fields) {
      const wrapper = document.createElement('label');
      const output = document.createElement('output');
      const input = document.createElement('input');
      input.type = 'range';
      Object.assign(input, { min, max, step, value: settings[key] });
      input.disabled = key === 'minHeight';
      wrapper.append(label, output, input);
      panel.append(wrapper);
      controls.set(key, { input, output });
      input.addEventListener('input', () => {
        settings[key] = input.valueAsNumber;
        if (key === 'width') settings.minHeight = settings.width;
        updateControls();
        applyGeometry();
        onChange();
      });
    }

    const pause = document.createElement('button');
    pause.type = 'button';
    pause.textContent = 'Стоп-кадр';
    pause.setAttribute('aria-pressed', 'false');
    pause.addEventListener('click', () => {
      frozen = !frozen;
      pause.textContent = frozen ? 'Продолжить' : 'Стоп-кадр';
      pause.setAttribute('aria-pressed', String(frozen));
      onChange();
    });
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.textContent = 'Копировать параметры';
    copy.addEventListener('click', async () => {
      const data = JSON.stringify({ ...settings, frozen }, null, 2);
      try {
        await navigator.clipboard.writeText(data);
        copy.textContent = 'Скопировано';
      } catch {
        const field = document.createElement('textarea');
        field.value = data;
        field.style.width = '100%';
        panel.append(field);
        field.select();
        if (document.execCommand('copy')) {
          field.remove();
          copy.textContent = 'Скопировано';
        }
      }
    });
    const locate = document.createElement('button');
    locate.type = 'button';
    locate.textContent = 'К плееру';
    locate.addEventListener('click', () => player.scrollIntoView({ block: 'center', behavior: 'smooth' }));
    panel.append(pause, copy, locate);
    updateControls();
    applyGeometry();

    return {
      get frozen() { return frozen; },
      render(profile, liveLevels, elapsed, audioTime) {
        if (frozen) return;
        if (audioTime !== null && settings.speed === 1) phase = audioTime;
        else phase += elapsed / 1000 * settings.speed;
        const time = profile ? phase % profile.duration : phase;
        let values = sampleInputs(profile, time, liveLevels);
        if (!values) {
          values = Array.from({ length: 5 }, (_, index) => .5 + .4 * Math.sin(phase * (4 + index) + index * 1.3));
        }
        const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
        const sync = settings.sync / 100;
        bars.forEach((bar, index) => {
          const target = interpolate(values, index, bars.length) * (1 - sync) + mean * sync;
          current[index] = advanceEnvelope(current[index], target, elapsed * settings.speed, settings);
          bar.style.setProperty('--bar-level', current[index].toFixed(3));
        });
      }
    };
  };
}
