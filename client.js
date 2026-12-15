window.__ModuleLoader__.load({
  id: 'dsh-call-panel',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    const POLL_URL = '/call-panel/pending';
    const ACK_URL = '/call-panel/ack';
    const POLL_MS = 2000;

    const CHIP = 34;
    const GAP = 6;
    const PAD = 8;
    const BOX_COLS = 4;
    const RAIL_WIDTH = 56;
    const RAIL_HEIGHT = 23;
    const RAIL_GAP = 4;
    const LAYOUT_KEY = 'dsh.call-panel.layout.v3';
    const LIT_KEY = 'dsh.call-panel.litAt.v1';
    const LAMP = '#d9a441';       // 亮灯：暖灯黄
    const LAMP_OFF = '#8c826b';   // 熄灭：灰暖色

    /** 每个会话最近一次“亮起来”的时间；C 方案按它排。 */
    const litAt = (() => {
      try {
        const raw = window.localStorage.getItem(LIT_KEY);
        const parsed = raw ? JSON.parse(raw) : null;
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
      } catch {
        return {};
      }
    })();
    function saveLitAt() {
      try {
        window.localStorage.setItem(LIT_KEY, JSON.stringify(litAt));
      } catch {
        // 存不了只影响这次刷新后的顺序，不影响灯。
      }
    }

    /** 一个会话要不要作为灯显示：归档默认关，用户勾选优先。 */
    function isLampShown(person, settings) {
      if (person.archived && settings.showArchived !== true) return false;
      const override = settings.visibility?.[person.id];
      if (typeof override === 'boolean') return override;
      return person.archived !== true;
    }

    function archivedSessionSet(ctx) {
      try {
        const store = ctx.get('workspaces');
        const snapshot = store?.list?.getSnapshot?.();
        const ids = Array.isArray(snapshot?.archivedSessionIds) ? snapshot.archivedSessionIds : [];
        return new Set(ids);
      } catch {
        return new Set();
      }
    }

    /**
     * 宿主 /available 给的配置。缺省就是“公开安全”：
     * 没有本机名字、没有本机入口、没有自定义音频。
     */
    const remote = {
      ready: false,
      partners: [],
      liuyanben: false,
      openableLabel: '',
      sound: '',
      customAudio: false,
      restAvailable: null,
      listeners: new Set(),
    };
    function setRemote(patch) {
      Object.assign(remote, patch, { ready: true });
      for (const listener of remote.listeners) listener();
    }
    function useRemote() {
      const [, force] = React.useState(0);
      React.useEffect(() => {
        const listener = () => force((count) => count + 1);
        remote.listeners.add(listener);
        return () => remote.listeners.delete(listener);
      }, []);
      return remote;
    }
    const overlayStyle = {
      position: 'fixed',
      inset: 0,
      zIndex: 2147483000,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'rgba(0,0,0,0.42)',
      backdropFilter: 'blur(2px)',
    };

    const cardStyle = {
      width: 'min(440px, 88vw)',
      boxSizing: 'border-box',
      background: 'var(--dsw-alias-bg-elevated, var(--dsw-alias-bg-base, #ffffff))',
      color: 'var(--dsw-alias-label-primary, #1a1a1a)',
      border: '1px solid var(--dsw-alias-separator, rgba(0,0,0,0.12))',
      borderRadius: 16,
      padding: '20px 22px 18px',
      boxShadow: '0 24px 64px rgba(0,0,0,0.42)',
      fontFamily: 'inherit',
      lineHeight: 1.55,
    };

    const fromStyle = {
      fontSize: 12,
      letterSpacing: '0.02em',
      color: 'var(--dsw-alias-label-secondary, #6b6b6b)',
      marginBottom: 6,
    };

    const titleStyle = { fontSize: 17, fontWeight: 600, margin: 0, whiteSpace: 'pre-wrap' };

    const bodyStyle = {
      fontSize: 13.5,
      marginTop: 8,
      color: 'var(--dsw-alias-label-secondary, #6b6b6b)',
      whiteSpace: 'pre-wrap',
    };

    const actionsStyle = { display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 18 };

    const baseButton = {
      font: 'inherit',
      fontSize: 13.5,
      padding: '7px 16px',
      borderRadius: 9,
      cursor: 'pointer',
      border: '1px solid transparent',
    };

    const quietButton = {
      ...baseButton,
      background: 'transparent',
      color: 'var(--dsw-alias-label-primary, #1a1a1a)',
      border: '1px solid var(--dsw-alias-separator, rgba(0,0,0,0.16))',
    };

    const loudButton = {
      ...baseButton,
      background: 'var(--dsw-alias-brand-primary, #4d6bfe)',
      color: '#fff',
    };

    const DOCK_VISIBLE_KEY = 'dsh.call-panel.dock.visible.v1';
    const dockStore = {
      visible: (() => {
        try {
          return window.localStorage.getItem(DOCK_VISIBLE_KEY) !== '0';
        } catch {
          return true;
        }
      })(),
      listeners: new Set(),
    };

    function setDockVisible(next) {
      dockStore.visible = next;
      try {
        window.localStorage.setItem(DOCK_VISIBLE_KEY, next ? '1' : '0');
      } catch {
        // Storage blocked; the toggle still works for this page.
      }
      for (const listener of dockStore.listeners) listener();
    }

    function useDockVisible() {
      const [, force] = React.useState(0);
      React.useEffect(() => {
        const listener = () => force((count) => count + 1);
        dockStore.listeners.add(listener);
        return () => dockStore.listeners.delete(listener);
      }, []);
      return dockStore.visible;
    }

    const SNAP_MARGIN = 8;
    const SNAP_THRESHOLD = 28;
    function snapPoint(x, y, width, height) {
      const maxX = Math.max(0, window.innerWidth - width);
      const maxY = Math.max(0, window.innerHeight - height);
      let nx = Math.min(maxX, Math.max(0, x));
      let ny = Math.min(maxY, Math.max(0, y));
      if (nx <= SNAP_THRESHOLD) nx = SNAP_MARGIN;
      else if (maxX - nx <= SNAP_THRESHOLD) nx = maxX - SNAP_MARGIN;
      if (ny <= SNAP_THRESHOLD) ny = SNAP_MARGIN;
      else if (maxY - ny <= SNAP_THRESHOLD) ny = maxY - SNAP_MARGIN;
      return { x: nx, y: ny };
    }
    function loadLayout() {
      try {
        const raw = window.localStorage.getItem(LAYOUT_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') {
            const box =
              parsed.box && Number.isFinite(parsed.box.x) && Number.isFinite(parsed.box.y)
                ? parsed.box
                : { x: 14, y: 96 };
            const order = Array.isArray(parsed.order)
              ? parsed.order.filter((name) => typeof name === 'string')
              : [];
            const free =
              parsed.free && typeof parsed.free === 'object' && !Array.isArray(parsed.free)
                ? parsed.free
                : {};
            return { box, order, free };
          }
        }
      } catch {
        // Fall through to the default layout.
      }
      return { box: { x: 14, y: 96 }, order: [], free: {} };
    }

    function saveLayout(layout) {
      try {
        window.localStorage.setItem(LAYOUT_KEY, JSON.stringify(layout));
      } catch {
        // Storage blocked; layout resets on reload.
      }
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.slots.inject('shell.overlay', () =>
          ctx.slots.register(
            { name: 'shell.overlay', id: 'light-settings', order: 990, label: () => '亮灯设置' },
            LightSettingsModal,
          ),
        );
        // ---------- 呼叫弹窗 ----------
        let chimeCtx = null;

        // ---------- 亮灯设置（颜色 / 文字 / 提示音） ----------
        const LIGHT_KEY = 'dsh.light.settings.v1';
        const LIGHT_DEFAULT = {
          sound: true,
          volume: 60,
          audioPath: '',
          restSound: true,
          restAudioPath: '',
          colors: {},
          labels: {},
          visibility: {},
          showArchived: false,
          litFirst: false,
          restOn: true,
          restAt: 60,
          contextDropAt: 20,
        };
        const lightStore = {
          value: (() => {
            try {
              const raw = window.localStorage.getItem(LIGHT_KEY);
              const parsed = raw ? JSON.parse(raw) : null;
              return { ...LIGHT_DEFAULT, ...(parsed && typeof parsed === 'object' ? parsed : {}) };
            } catch {
              return { ...LIGHT_DEFAULT };
            }
          })(),
          open: false,
          listeners: new Set(),
        };
        function setLightSettings(patch) {
          lightStore.value = { ...lightStore.value, ...patch };
          try {
            window.localStorage.setItem(LIGHT_KEY, JSON.stringify(lightStore.value));
          } catch {
            // 存不了也不影响本次使用
          }
          for (const listener of lightStore.listeners) listener();
        }
        function setSettingsOpen(next) {
          lightStore.open = next;
          for (const listener of lightStore.listeners) listener();
        }
        function useLightStore() {
          const [, force] = React.useState(0);
          React.useEffect(() => {
            const listener = () => force((count) => count + 1);
            lightStore.listeners.add(listener);
            return () => lightStore.listeners.delete(listener);
          }, []);
          return { settings: lightStore.value, open: lightStore.open };
        }

        let cueAudio = null;
        let restCueAudio = null;
        function playChime(volume) {
          try {
            const Ctor = window.AudioContext || window.webkitAudioContext;
            if (!Ctor) return;
            if (!chimeCtx) chimeCtx = new Ctor();
            if (chimeCtx.state === 'suspended') void chimeCtx.resume().catch(() => {});
            const level = Math.max(0.0001, Math.min(1, volume)) * 0.09;
            const start = chimeCtx.currentTime;
            const notes = [
              [880.0, 0],
              [1174.66, 0.11],
              [1567.98, 0.22],
            ];
            for (const [freq, offset] of notes) {
              const osc = chimeCtx.createOscillator();
              const gain = chimeCtx.createGain();
              osc.type = 'sine';
              osc.frequency.value = freq;
              gain.gain.setValueAtTime(0.0001, start + offset);
              gain.gain.linearRampToValueAtTime(level, start + offset + 0.02);
              gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + 0.42);
              osc.connect(gain);
              gain.connect(chimeCtx.destination);
              osc.start(start + offset);
              osc.stop(start + offset + 0.45);
            }
          } catch {
            // 没声音也不影响弹窗
          }
        }

        /** 有自定义音频就播它，播不了/没设置就退回默认三音。 */
        function playCue() {
          const settings = lightStore.value;
          if (!settings.sound) return;
          const volume = Math.max(0, Math.min(100, Number(settings.volume) || 0)) / 100;
          const path = remote.customAudio
            ? String(settings.audioPath || '').trim() || remote.sound
            : '';
          if (path) {
            try {
              const url = `/call-panel/audio?path=${encodeURIComponent(path)}`;
              if (!cueAudio) cueAudio = new Audio();
              if (cueAudio.getAttribute('data-src') !== url) {
                cueAudio.setAttribute('data-src', url);
                cueAudio.src = url;
              }
              cueAudio.volume = volume;
              cueAudio.currentTime = 0;
              const playing = cueAudio.play();
              if (playing && typeof playing.catch === 'function') {
                playing.catch(() => playChime(volume));
              }
              return;
            } catch {
              // 落到默认音
            }
          }
          playChime(volume);
        }

        /** 茶歇音：比呼叫三音低、慢、轻，像“叮—咚”而不是催促。 */
        function playRestChime(volume) {
          try {
            const Ctor = window.AudioContext || window.webkitAudioContext;
            if (!Ctor) return;
            if (!chimeCtx) chimeCtx = new Ctor();
            if (chimeCtx.state === 'suspended') void chimeCtx.resume().catch(() => {});
            const level = Math.max(0.0001, Math.min(1, volume)) * 0.055;
            const start = chimeCtx.currentTime;
            const notes = [
              [783.99, 0],
              [659.25, 0.22],
            ];
            for (const [freq, offset] of notes) {
              const osc = chimeCtx.createOscillator();
              const gain = chimeCtx.createGain();
              osc.type = 'sine';
              osc.frequency.value = freq;
              gain.gain.setValueAtTime(0.0001, start + offset);
              gain.gain.linearRampToValueAtTime(level, start + offset + 0.035);
              gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + 0.75);
              osc.connect(gain);
              gain.connect(chimeCtx.destination);
              osc.start(start + offset);
              osc.stop(start + offset + 0.8);
            }
          } catch {
            // 没声音也不影响弹窗
          }
        }

        /** 茶歇自定义音频；没设置/播不了退回茶歇默认音，不复用呼叫音。 */
        function playRestCue() {
          const settings = lightStore.value;
          if (settings.restSound === false) return;
          const volume = Math.max(0, Math.min(100, Number(settings.volume) || 0)) / 100;
          const path = remote.customAudio
            ? String(settings.restAudioPath || '').trim()
            : '';
          if (path) {
            try {
              const url = `/call-panel/audio?path=${encodeURIComponent(path)}`;
              if (!restCueAudio) restCueAudio = new Audio();
              if (restCueAudio.getAttribute('data-src') !== url) {
                restCueAudio.setAttribute('data-src', url);
                restCueAudio.src = url;
              }
              restCueAudio.volume = volume;
              restCueAudio.currentTime = 0;
              const playing = restCueAudio.play();
              if (playing && typeof playing.catch === 'function') {
                playing.catch(() => playRestChime(volume));
              }
              return;
            } catch {
              // 落到茶歇默认音
            }
          }
          playRestChime(volume);
        }

        function LightSettingsModal(props) {
          const sources = useSessionSources(props);
          const { settings, open } = useLightStore();
          const conf = useRemote();
          const [path, setPath] = React.useState(settings.audioPath || '');
          const [restPath, setRestPath] = React.useState(settings.restAudioPath || '');
          React.useEffect(() => {
            if (open) {
              setPath(settings.audioPath || '');
              setRestPath(settings.restAudioPath || '');
            }
          }, [open]);

          React.useEffect(() => {
            if (!open) return undefined;
            const onKey = (event) => {
              if (event.key === 'Escape') {
                event.preventDefault();
                setSettingsOpen(false);
              }
            };
            window.addEventListener('keydown', onKey);
            return () => window.removeEventListener('keydown', onKey);
          }, [open]);

          if (!open) return null;

          const overlay = {
            position: 'fixed',
            inset: 0,
            zIndex: 2147482800,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'rgba(0,0,0,0.4)',
          };
          const card = {
            width: 'min(430px, 90vw)',
            maxHeight: '80vh',
            overflowY: 'auto',
            boxSizing: 'border-box',
            borderRadius: 16,
            padding: '18px 20px',
            background: 'var(--dsw-alias-bg-elevated, var(--dsw-alias-bg-base, #ffffff))',
            color: 'var(--dsw-alias-label-primary, #1a1a1a)',
            border: '1px solid var(--dsw-alias-separator, rgba(0,0,0,0.12))',
            boxShadow: '0 24px 64px rgba(0,0,0,0.42)',
            fontFamily: 'inherit',
            fontSize: 13,
          };
          const labelStyle = { fontSize: 12, color: 'var(--dsw-alias-label-secondary, #6b6b6b)', marginBottom: 4 };
          const rowStyle = { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 };
          const inputStyle = {
            flex: 1,
            minWidth: 0,
            font: 'inherit',
            fontSize: 12.5,
            padding: '5px 8px',
            borderRadius: 7,
            border: '1px solid var(--dsw-alias-separator, rgba(0,0,0,0.18))',
            background: 'transparent',
            color: 'inherit',
          };

          const live = readPartners(sources);
          const persons = live.length
            ? live
            : conf.partners.map((person) => ({
                id: person.name,
                name: person.name,
                color: person.color,
                archived: false,
              }));
          const visiblePersons = persons.filter(
            (person) => settings.showArchived === true || person.archived !== true,
          );
          const setLampVisibility = (id, checked) => {
            setLightSettings({
              visibility: { ...(lightStore.value.visibility || {}), [id]: checked },
            });
          };
          const restAt = Math.max(50, Math.min(80, Number(settings.restAt) || 60));
          const restReset = Math.max(0, restAt - 5);
          const contextDropAt = Math.max(5, Math.min(50, Number(settings.contextDropAt) || 20));

          return h(
            'div',
            {
              style: overlay,
              role: 'presentation',
              onClick: (event) => {
                if (event.target === event.currentTarget) setSettingsOpen(false);
              },
            },
            h(
              'div',
              { style: card, role: 'dialog', 'aria-modal': 'true', 'aria-label': '亮灯设置' },
              h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 } },
                h('span', { style: { fontSize: 15, fontWeight: 600 } }, '亮灯 · 设置'),
                h('button', {
                  type: 'button',
                  onClick: () => setSettingsOpen(false),
                  style: { border: 'none', background: 'transparent', color: 'inherit', cursor: 'pointer', fontSize: 16, lineHeight: 1 },
                }, '×'),
              ),
              h('div', { style: { ...labelStyle, fontWeight: 600 } }, '提示音'),
              h('div', { style: rowStyle },
                h('label', { style: { display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' } },
                  h('input', {
                    type: 'checkbox',
                    checked: settings.sound !== false,
                    onChange: (event) => setLightSettings({ sound: event.target.checked }),
                  }),
                  '开启提示音',
                ),
                h('label', { style: { display: 'flex', alignItems: 'center', gap: 6, cursor: conf.restAvailable === true ? 'pointer' : 'default' } },
                  h('input', {
                    type: 'checkbox',
                    disabled: conf.restAvailable !== true,
                    checked: conf.restAvailable === true && settings.restSound !== false,
                    onChange: (event) => setLightSettings({ restSound: event.target.checked }),
                  }),
                  '茶歇提示音',
                ),
                h('span', { style: { ...labelStyle, margin: 0 } }, '音量'),
                h('input', {
                  type: 'range',
                  min: 0,
                  max: 100,
                  value: Number(settings.volume) || 0,
                  onChange: (event) => setLightSettings({ volume: Number(event.target.value) }),
                  style: { width: 120 },
                }),
                h('span', { style: { fontSize: 12 } }, `${Number(settings.volume) || 0}`),
              ),
              h('div', { style: { ...labelStyle, fontWeight: 600, marginTop: 10 } }, '休息提醒'),
              h('div', { style: rowStyle },
                h('label', { style: { display: 'flex', alignItems: 'center', gap: 6, cursor: conf.restAvailable ? 'pointer' : 'default' } },
                  h('input', {
                    type: 'checkbox',
                    disabled: conf.restAvailable !== true,
                    checked: conf.restAvailable === true && settings.restOn !== false,
                    onChange: (event) => setLightSettings({ restOn: event.target.checked }),
                  }),
                  '开启',
                ),
                h('span', { style: { ...labelStyle, margin: 0 } }, '到'),
                h('input', {
                  type: 'number',
                  min: 50,
                  max: 80,
                  step: 1,
                  disabled: conf.restAvailable !== true,
                  value: restAt,
                  onChange: (event) => {
                    const value = Number(event.target.value);
                    if (Number.isFinite(value)) {
                      setLightSettings({ restAt: Math.max(50, Math.min(80, Math.round(value))) });
                    }
                  },
                  style: { ...inputStyle, flex: 'none', width: 64, textAlign: 'center' },
                }),
                h('span', { style: { fontSize: 12 } }, '%'),
              ),
              h('div', { style: { ...labelStyle, marginTop: -2, lineHeight: 1.5 } },
                conf.restAvailable === false
                  ? '本功能需要 dsh context 插件'
                  : conf.restAvailable === true
                    ? `默认 ${restAt}%（约 ±5%）；到点弹一次，降到 ${restReset}% 以下才会再弹。`
                    : '暂时无法确认 dsh context 是否已装；刷新试试。'),
              h('div', { style: { ...labelStyle, fontWeight: 600, marginTop: 10 } }, '上下文减少提示'),
              h('div', { style: rowStyle },
                h('span', { style: { ...labelStyle, margin: 0 } }, '比上次休息提醒低'),
                h('input', {
                  type: 'number',
                  min: 5,
                  max: 50,
                  step: 1,
                  disabled: conf.restAvailable !== true,
                  value: contextDropAt,
                  onChange: (event) => {
                    const value = Number(event.target.value);
                    if (Number.isFinite(value)) {
                      setLightSettings({ contextDropAt: Math.max(5, Math.min(50, Math.round(value))) });
                    }
                  },
                  style: { ...inputStyle, flex: 'none', width: 64, textAlign: 'center' },
                }),
                h('span', { style: { fontSize: 12 } }, '%'),
              ),
              h('div', { style: { ...labelStyle, marginTop: -2, lineHeight: 1.5 } },
                '到点只给 agent 一条回读提示，不弹窗；按会话独立，没有休息基准不触发。',
              ),
              ...(conf.customAudio
                ? [
                    h('div', { key: 'audio-label-call', style: labelStyle }, '呼叫提示音（留空 = 默认三音）'),
                    h(
                      'div',
                      { key: 'audio-row-call', style: rowStyle },
                      h('input', {
                        type: 'text',
                        value: path,
                        placeholder: '相对工作区的音频路径',
                        onChange: (event) => setPath(event.target.value),
                        onBlur: () => setLightSettings({ audioPath: path.trim() }),
                        style: inputStyle,
                      }),
                      h('button', {
                        type: 'button',
                        onClick: () => setLightSettings({ audioPath: path.trim() }),
                        style: { font: 'inherit', fontSize: 12, padding: '5px 10px', borderRadius: 7, cursor: 'pointer', border: '1px solid var(--dsw-alias-separator, rgba(0,0,0,0.18))', background: 'transparent', color: 'inherit' },
                      }, '应用'),
                      h('button', {
                        type: 'button',
                        onClick: () => playCue(),
                        style: { font: 'inherit', fontSize: 12, padding: '5px 10px', borderRadius: 7, cursor: 'pointer', border: '1px solid var(--dsw-alias-separator, rgba(0,0,0,0.18))', background: 'transparent', color: 'inherit' },
                      }, '试听'),
                    ),
                    h('div', { key: 'audio-label-rest', style: labelStyle }, '茶歇提示音（留空 = 默认叮—咚）'),
                    h(
                      'div',
                      { key: 'audio-row-rest', style: rowStyle },
                      h('input', {
                        type: 'text',
                        value: restPath,
                        placeholder: '相对工作区的音频路径',
                        disabled: conf.restAvailable !== true,
                        onChange: (event) => setRestPath(event.target.value),
                        onBlur: () => setLightSettings({ restAudioPath: restPath.trim() }),
                        style: inputStyle,
                      }),
                      h('button', {
                        type: 'button',
                        disabled: conf.restAvailable !== true,
                        onClick: () => setLightSettings({ restAudioPath: restPath.trim() }),
                        style: { font: 'inherit', fontSize: 12, padding: '5px 10px', borderRadius: 7, cursor: conf.restAvailable === true ? 'pointer' : 'default', border: '1px solid var(--dsw-alias-separator, rgba(0,0,0,0.18))', background: 'transparent', color: 'inherit' },
                      }, '应用'),
                      h('button', {
                        type: 'button',
                        disabled: conf.restAvailable !== true,
                        onClick: () => playRestCue(),
                        style: { font: 'inherit', fontSize: 12, padding: '5px 10px', borderRadius: 7, cursor: conf.restAvailable === true ? 'pointer' : 'default', border: '1px solid var(--dsw-alias-separator, rgba(0,0,0,0.18))', background: 'transparent', color: 'inherit' },
                      }, '试听'),
                    ),
                  ]
                : []),
              h('div', { style: { ...labelStyle, marginTop: 8, fontWeight: 600 } }, '颜色 / 文字'),
              h(
                'label',
                {
                  style: {
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    marginBottom: 8,
                    fontSize: 12,
                    color: 'var(--dsw-alias-label-secondary, #6b6b6b)',
                    cursor: 'pointer',
                  },
                },
                h('input', {
                  type: 'checkbox',
                  checked: settings.showArchived === true,
                  onChange: (event) => setLightSettings({ showArchived: event.target.checked }),
                }),
                '显示已归档伙伴',
              ),
              h(
                'label',
                {
                  title: '新亮起的排最前；关掉恢复手动顺序',
                  style: {
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    marginBottom: 8,
                    fontSize: 12,
                    color: 'var(--dsw-alias-label-secondary, #6b6b6b)',
                    cursor: 'pointer',
                  },
                },
                h('input', {
                  type: 'checkbox',
                  checked: settings.litFirst === true,
                  onChange: (event) => setLightSettings({ litFirst: event.target.checked }),
                }),
                '亮灯伙伴靠前',
                h('span', { style: { fontSize: 10.5, color: '#999' } }, '（最近亮起优先）'),
              ),
              ...visiblePersons.map((person) => {
                const name = person.name;
                const key = person.id || name;
                const legacyName = person.partnerName || name;
                const legacyColor = person.partnerName
                  ? lightStore.value.colors[person.partnerName]
                  : undefined;
                const legacyLabel = person.partnerName
                  ? lightStore.value.labels[person.partnerName]
                  : undefined;
                const color =
                  lightStore.value.colors[key] ||
                  legacyColor ||
                  lightStore.value.colors[name] ||
                  person.color;
                const label =
                  lightStore.value.labels[key] ||
                  legacyLabel ||
                  lightStore.value.labels[name] ||
                  legacyName.slice(0, 1);
                return h(
                  'div',
                  { key, style: rowStyle },
                  h('input', {
                    type: 'checkbox',
                    checked: isLampShown(person, settings),
                    onChange: (event) => setLampVisibility(key, event.target.checked),
                    title: '显示这盏灯',
                    style: { margin: 0, flex: 'none', cursor: 'pointer', accentColor: '#4d6bfe' },
                  }),
                  h(
                    'span',
                    {
                      title: name,
                      style: {
                        width: 118,
                        fontSize: 12.5,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        flex: 'none',
                      },
                    },
                    name,
                  ),
                  h('input', {
                    type: 'color',
                    value: color,
                    onChange: (event) => setLightSettings({ colors: { ...lightStore.value.colors, [key]: event.target.value } }),
                    style: { width: 34, height: 26, padding: 0, border: 'none', background: 'transparent', cursor: 'pointer' },
                  }),
                  h('input', {
                    type: 'text',
                    value: label,
                    maxLength: 2,
                    onChange: (event) => setLightSettings({ labels: { ...lightStore.value.labels, [key]: event.target.value } }),
                    style: { ...inputStyle, width: 40, flex: 'none', textAlign: 'center' },
                  }),
                  h('button', {
                    type: 'button',
                    title: '恢复默认',
                    onClick: () => {
                      const colors = { ...lightStore.value.colors };
                      const labels = { ...lightStore.value.labels };
                      delete colors[key];
                      delete colors[name];
                      delete labels[key];
                      delete labels[name];
                      if (legacyName !== name) {
                        delete colors[legacyName];
                        delete labels[legacyName];
                      }
                      setLightSettings({ colors, labels });
                    },
                    style: { font: 'inherit', fontSize: 11, padding: '3px 7px', borderRadius: 6, cursor: 'pointer', border: '1px solid var(--dsw-alias-separator, rgba(0,0,0,0.18))', background: 'transparent', color: 'inherit' },
                  }, '默认'),
                );
              }),
              h('div', { style: { ...labelStyle, marginTop: 10, lineHeight: 1.5 } },
                conf.customAudio
                  ? '音频只认工作区里的 .mp3 / .wav / .ogg / .m4a；放好文件、把路径填进来即可。设置存在这台电脑的浏览器里。'
                  : '这个版本只用内置三音；音量和开关仍然可调。设置存在这台电脑的浏览器里。'),
            ),
          );
        }

        function CallOverlay() {
          const { settings } = useLightStore();
          const conf = useRemote();
          const [item, setItem] = React.useState(null);
          const [restItem, setRestItem] = React.useState(null);
          const [error, setError] = React.useState('');
          const lastId = React.useRef(null);
          const restReminded = React.useRef(new Set());
          const contextBaselines = React.useRef(new Map());
          const restNotified = React.useRef(new Set());

          React.useEffect(() => {
            let alive = true;
            const tick = async () => {
              try {
                const response = await fetch(POLL_URL, { cache: 'no-store' });
                if (!response.ok) return;
                const data = await response.json();
                const list = Array.isArray(data && data.items) ? data.items : [];
                const first = list[0];
                if (alive && first && first.id !== lastId.current) {
                  lastId.current = first.id;
                  setError('');
                  setItem(first);
                  playCue();
                }
              } catch {
                // Host not ready: try again next tick.
              }
            };
            tick();
            const timer = window.setInterval(tick, POLL_MS);
            return () => {
              alive = false;
              window.clearInterval(timer);
            };
          }, []);

          React.useEffect(() => {
            if (settings.restOn === false) {
              setRestItem(null);
              return undefined;
            }
            if (restItem) return undefined;
            let alive = true;
            const check = () => {
              if (!alive) return;
              const next = pickRestAlert(lightStore.value, restReminded.current);
              if (next) {
                if (Number.isFinite(next.pct)) {
                  contextBaselines.current.set(next.session, next.pct);
                }
                const alertId = `rest-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
                setRestItem({ ...next, alertId });
                playRestCue();
              }
              const drop = pickContextDrop(lightStore.value, contextBaselines.current);
              if (drop) {
                const eventId = `context-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
                console.info('[亮灯] context-compressed', {
                  sessionId: drop.sessionId,
                  fromPct: drop.fromPct,
                  toPct: drop.toPct,
                  baseline: drop.fromPct,
                  restAt: settings.restAt,
                  eventId,
                });
                void fetch('/call-panel/context-compressed', {
                  method: 'POST',
                  headers: { 'content-type': 'application/json' },
                  body: JSON.stringify({
                    sessionId: drop.sessionId,
                    eventId,
                    fromPct: drop.fromPct,
                    toPct: drop.toPct,
                  }),
                }).catch(() => {
                  // 事件丢了不阻断会话，也不重放
                });
              }
            };
            check();
            const timer = window.setInterval(check, POLL_MS);
            return () => {
              alive = false;
              window.clearInterval(timer);
            };
          }, [restItem, settings.restOn, settings.restAt, conf.ready, conf.restAvailable]);

          // 只有休息弹窗真的成为当前可见层时才通知；被 call_user 盖住时先不发。
          React.useEffect(() => {
            if (!restItem || item) return;
            const alertId = restItem.alertId;
            if (!alertId || restNotified.current.has(alertId)) return;
            restNotified.current.add(alertId);
            void fetch('/call-panel/rest-alert', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ sessionId: restItem.session, alertId }),
            }).catch(() => {
              // 旧宿主 404 / 未登录 401 都不影响休息弹窗
            });
          }, [restItem, item]);

          const doneRest = (sessionId) => {
            if (!sessionId) return;
            void fetch('/call-panel/rest-alert/done', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ sessionId }),
              keepalive: true,
            }).catch(() => {
              // Host 不在或旧版：忽略
            });
          };

          React.useEffect(() => {
            if (!restItem) return undefined;
            const sessionId = restItem.session;
            const onHide = () => doneRest(sessionId);
            window.addEventListener('pagehide', onHide);
            return () => window.removeEventListener('pagehide', onHide);
          }, [restItem]);

          const ack = async (id) => {
            try {
              await fetch(ACK_URL, {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ id }),
              });
            } catch {
              // Stays pending on the host; it returns on the next poll.
            }
          };

          const close = () => {
            if (item) {
              const current = item;
              setItem(null);
              setError('');
              void ack(current.id);
              return;
            }
            if (restItem) {
              doneRest(restItem.session);
              setRestItem(null);
              setError('');
            }
          };

          const jump = () => {
            const current = item || restItem;
            if (!current || !current.session) return;
            const id = current.session;

            if (id.startsWith('cs_')) {
              setError(
                '这个呼叫带的是跨会话别名（cs_...），不是真实会话 id。让发起的伙伴改用 session-... 再弹一次。',
              );
              return;
            }

            const archived =
              ctx.get('workspaces')?.list?.getSnapshot?.().archivedSessionIds?.includes(id) ===
              true;
            if (archived) {
              setError('这个会话已经归档；先在侧栏“全部对话（显示已归档）”里取消归档，再跳。');
              return;
            }

            try {
              const workspace = ctx.get('uiWorkspace');
              if (!workspace || typeof workspace.openSession !== 'function') {
                setError('这个界面没有会话导航，跳不过去。');
                return;
              }
              workspace.openSession(id);
            } catch (failure) {
              setError(`跳转失败：${failure?.message || failure}`);
              return;
            }

            if (item) {
              setItem(null);
              void ack(item.id);
            } else {
              doneRest(restItem.session);
              setRestItem(null);
            }
            setError('');
          };

          React.useEffect(() => {
            if (!item && !restItem) return undefined;
            const onKey = (event) => {
              if (event.key === 'Escape') {
                event.preventDefault();
                close();
              }
            };
            window.addEventListener('keydown', onKey);
            return () => window.removeEventListener('keydown', onKey);
          });

          const active = item || restItem;
          if (!active) return null;

          return h(
            'div',
            { style: overlayStyle, role: 'presentation' },
            h(
              'div',
              { style: cardStyle, role: 'dialog', 'aria-modal': 'true', 'aria-label': active.title },
              h('div', { style: fromStyle }, String(active.from || '伙伴')),
              h('p', { style: titleStyle }, String(active.title || '有事找你')),
              active.body ? h('div', { style: bodyStyle }, String(active.body)) : null,
              error
                ? h(
                    'div',
                    {
                      style: {
                        marginTop: 10,
                        fontSize: 12,
                        lineHeight: 1.5,
                        color: '#cf2f2f',
                        whiteSpace: 'pre-wrap',
                      },
                    },
                    error,
                  )
                : null,
              h(
                'div',
                { style: actionsStyle },
                h('button', { type: 'button', style: quietButton, onClick: close }, '确认'),
                active.session
                  ? h('button', { type: 'button', style: loudButton, onClick: jump }, '跳转')
                  : null,
              ),
            ),
          );
        }

        // ---------- 伙伴头像：独立可拖 + 一个透明盒子 ----------
        const AUTO_COLORS = [
          '#5b8def', '#4aa3a2', '#b07de0', '#d98b4a',
          '#7f8a99', '#c96f8e', '#5aa469', '#c9a227',
          '#7d6bd6', '#3f8f7a', '#b5543a', '#4f7f8a',
        ];
        /** 同一个会话 id 永远同一个颜色，和它排第几无关。 */
        function autoColor(id) {
          let hash = 0;
          for (let index = 0; index < id.length; index += 1) {
            hash = (hash * 31 + id.charCodeAt(index)) >>> 0;
          }
          return AUTO_COLORS[hash % AUTO_COLORS.length];
        }

        /** 列出当前工作区的全部顶层会话，一个不落。 */
        function useSessionSources(props) {
          const list =
            props && typeof props.useSessions === 'function'
              ? props.useSessions((state) => state)
              : null;
          const statuses =
            props && typeof props.useSessionStatus === 'function'
              ? props.useSessionStatus((state) => state)
              : null;
          const workspaces =
            props && typeof props.useWorkspaces === 'function'
              ? props.useWorkspaces((state) => state)
              : null;
          return { list, statuses, workspaces };
        }

        function readPartners(sources = {}) {
          try {
            const sessions = sources.sessions ?? ctx.get('sessions');
            const list =
              sources.list ??
              (sessions && sessions.list && sessions.list.getSnapshot
                ? sessions.list.getSnapshot()
                : sessions && Array.isArray(sessions.ids)
                  ? sessions
                  : null);
            const statuses =
              sources.statuses ??
              ctx.get('uiSession')?.sessionStatus?.getSnapshot?.() ??
              null;
            if (!list || !Array.isArray(list.ids)) return [];
            const archived =
              sources.workspaces && Array.isArray(sources.workspaces.archivedSessionIds)
                ? new Set(sources.workspaces.archivedSessionIds)
                : archivedSessionSet(ctx);
            const found = [];
            const seen = new Set();
            let litChanged = false;
            for (const id of list.ids) {
              const session = list.byId ? list.byId[id] : null;
              if (!session || session.blank === true) continue;
              if (session.origin === 'subagent' || session.parentId != null) continue;
              const title = String(session.displayTitle || session.title || '').trim();
              const who = remote.partners.find((person) => title.includes(person.name));
              const status =
                statuses && typeof statuses.get === 'function' ? statuses.get(id) : null;
              const unread =
                status?.completionUnread === true || status?.pendingInteraction != null;
              const activityAt = Number(session.updatedAt) || 0;
              seen.add(id);
              if (unread) {
                const previous = Number.isFinite(litAt[id]) ? litAt[id] : 0;
                const next = Math.max(previous, activityAt);
                const value = next > 0 ? next : Date.now();
                if (!Number.isFinite(litAt[id]) || value !== litAt[id]) {
                  litAt[id] = value;
                  litChanged = true;
                }
              } else if (litAt[id] !== undefined) {
                delete litAt[id];
                litChanged = true;
              }
              found.push({
                id,
                key: id,
                name: title || '未命名',
                partnerName: who ? who.name : '',
                title: title || '未命名',
                color: who ? who.color : autoColor(id),
                archived: archived.has(id),
                running: status?.running === true,
                unread,
                litAt: litAt[id] || 0,
              });
            }
            for (const id of Object.keys(litAt)) {
              if (!seen.has(id)) {
                delete litAt[id];
                litChanged = true;
              }
            }
            if (litChanged) saveLitAt();
            return found;
          } catch {
            return [];
          }
        }

        /**
         * 与宿主 tokenMeter 的 contextPressure 同一套输入；dsh-context 只是可选时间线。
         * 优先 projectedTokens，其次 pressureTokens，再退回“上次请求 prompt + 时间线增量”，最后用时间线当前 total。
         * 这是客户端投影，不是服务；没有这些投影就返回 null，静默跳过。
         */
        function restPercentOf(session, values) {
          try {
            const pressure = values?.contextPressure;
            const timeline = values?.contextTimeline;
            const current = timeline?.current;
            const requests = Array.isArray(timeline?.requests) ? timeline.requests : [];
            const last =
              timeline?.last ??
              (requests.length ? requests[requests.length - 1] : null);

            const num = (value) =>
              typeof value === 'number' && Number.isFinite(value) ? value : null;

            let tokens = num(pressure?.projectedTokens);
            if (tokens === null) tokens = num(pressure?.pressureTokens);
            if (tokens === null && last && current) {
              const prompt = num(last.prompt);
              const total = num(current.total);
              const lastTotal = num(last.total);
              if (prompt !== null && total !== null && lastTotal !== null) {
                tokens = prompt + (total - lastTotal);
              }
            }
            if (tokens === null && timeline?.sums && typeof timeline.sums === 'object') {
              let sum = 0;
              let any = false;
              for (const value of Object.values(timeline.sums)) {
                const n = num(value);
                if (n !== null) {
                  sum += n;
                  any = true;
                }
              }
              const system = num(timeline.systemTokens);
              const tools = num(timeline.toolsTokens);
              if (any || system !== null || tools !== null) {
                tokens = sum + (system ?? 0) + (tools ?? 0);
              }
            }
            if (tokens === null) tokens = num(current?.total);

            const window = num(pressure?.contextWindow) ?? num(timeline?.contextWindow);
            if (tokens === null || tokens < 0) return null;
            if (window === null || window <= 0) return null;
            return Math.min(100, Math.round((tokens / window) * 1000) / 10);
          } catch {
            return null;
          }
        }

        /** 找到第一个刚越过阈值的会话；每个会话只提醒一次，降到阈值-5 以下才重置。 */
        function pickRestAlert(settings, reminded) {
          if (remote.restAvailable !== true) return null;
          if (settings.restOn === false) return null;
          const configured = Number(settings.restAt);
          const threshold =
            Number.isFinite(configured) && configured > 0 && configured <= 100
              ? configured
              : 60;
          const reset = Math.max(0, threshold - 5);

          try {
            const sessions = ctx.get('sessions');
            const list =
              sessions && sessions.list && sessions.list.getSnapshot
                ? sessions.list.getSnapshot()
                : null;
            if (!list || !Array.isArray(list.ids)) return null;
            const archived = archivedSessionSet(ctx);

            for (const id of list.ids) {
              const session = list.byId ? list.byId[id] : null;
              if (!session || session.blank === true) {
                reminded.delete(id);
                continue;
              }
              if (session.origin === 'subagent' || session.parentId != null) continue;
              if (archived.has(id)) {
                reminded.delete(id);
                continue;
              }

              const values = {
                ...(session.projectionValues || {}),
                ...(list.projectionsBySession?.[id]?.values || {}),
              };
              const pct = restPercentOf(session, values);
              if (pct === null) continue;
              if (pct < reset) {
                reminded.delete(id);
                continue;
              }
              if (pct < threshold || reminded.has(id)) continue;

              reminded.add(id);
              const name =
                String(session.displayTitle || session.title || '').trim() || '这个会话';
              return {
                id: `rest-${id}-${Date.now()}`,
                local: true,
                from: '亮灯',
                title: '茶歇时间~',
                body: `${name}已经很累啦~要不要休息一下呢~？`,
                session: id,
                pct,
              };
            }
          } catch {
            // 投影没到 / 页面还没就绪：下一次 tick 再试。
          }
          return null;
        }

        /**
         * 上次 60% 休息提醒后，百分比掉到基准-YY 以下；每个会话独立。
         * 触发后把基准重置为当前百分比，事件丢了不重放。
         */
        function pickContextDrop(settings, baselines) {
          const configured = Number(settings.contextDropAt);
          const drop =
            Number.isFinite(configured) && configured >= 5 && configured <= 50
              ? Math.round(configured)
              : 20;
          try {
            const sessions = ctx.get('sessions');
            const list =
              sessions && sessions.list && sessions.list.getSnapshot
                ? sessions.list.getSnapshot()
                : null;
            if (!list || !Array.isArray(list.ids)) return null;
            const archived = archivedSessionSet(ctx);

            for (const id of list.ids) {
              const session = list.byId ? list.byId[id] : null;
              if (!session || session.blank === true || session.origin === 'subagent' || session.parentId != null) {
                baselines.delete(id);
                continue;
              }
              if (archived.has(id)) {
                baselines.delete(id);
                continue;
              }
              const base = baselines.get(id);
              if (typeof base !== 'number' || !Number.isFinite(base)) continue;
              const values = {
                ...(session.projectionValues || {}),
                ...(list.projectionsBySession?.[id]?.values || {}),
              };
              const pct = restPercentOf(session, values);
              if (pct === null) continue;
              if (pct <= base - drop) {
                baselines.set(id, pct);
                return { sessionId: id, fromPct: base, toPct: pct };
              }
            }
          } catch {
            // 投影没到 / 页面还没就绪：下一次 tick 再试。
          }
          return null;
        }

        function PartnerChip({ person, pos, onDrop, onOpen, moving }) {
          const [dragging, setDragging] = React.useState(null);
          const drag = React.useRef(null);
          const latest = React.useRef(null);
          const moved = React.useRef(0);
          const [hover, setHover] = React.useState(false);

          const onPointerDown = (event) => {
            if (event.button !== 0) return;
            event.stopPropagation();
            drag.current = { dx: event.clientX - pos.x, dy: event.clientY - pos.y };
            moved.current = 0;
            if (typeof event.currentTarget.setPointerCapture === 'function') {
              event.currentTarget.setPointerCapture(event.pointerId);
            }
          };

          const onPointerMove = (event) => {
            const current = drag.current;
            if (!current) return;
            const next = {
              x: Math.max(0, event.clientX - current.dx),
              y: Math.max(0, event.clientY - current.dy),
            };
            moved.current += Math.abs(next.x - pos.x) + Math.abs(next.y - pos.y);
            latest.current = next;
            setDragging(next);
          };

          const onPointerUp = () => {
            const current = drag.current;
            drag.current = null;
            const landed = latest.current;
            latest.current = null;
            setDragging(null);
            if (!current) return;
            if (moved.current <= 6) {
              onOpen(person.id);
              return;
            }
            if (landed) onDrop(person.id, landed);
          };

          const shown = dragging ?? pos;
          const filled = person.unread;

          return h(
            'div',
            {
              title: person.unread ? `${person.name}（有未读）` : person.name,
              onPointerDown,
              onPointerMove,
              onPointerUp,
              onPointerCancel: onPointerUp,
              onMouseEnter: () => setHover(true),
              onMouseLeave: () => setHover(false),
              style: {
                position: 'fixed',
                left: shown.x,
                top: shown.y,
                zIndex: dragging ? 2147482500 : 2147482000,
                width: CHIP,
                height: CHIP,
                boxSizing: 'border-box',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 9,
                border: `2px solid ${person.color}`,
                background: filled ? person.color : 'transparent',
                color: filled ? '#fff' : person.color,
                fontSize: 13,
                fontWeight: 600,
                lineHeight: 1,
                cursor: dragging ? 'grabbing' : 'pointer',
                userSelect: 'none',
                touchAction: 'none',
                WebkitAppRegion: 'no-drag',
                pointerEvents: 'auto',
                boxShadow: hover || dragging ? '0 6px 18px rgba(0,0,0,0.3)' : 'none',
                transform: hover && !dragging ? 'scale(1.08)' : 'scale(1)',
                transition: dragging || moving
                  ? 'none'
                  : 'transform 120ms ease, box-shadow 120ms ease, background 120ms ease, left 120ms ease, top 120ms ease',
              },
            },
            person.label || person.name.slice(0, 1),
          );
        }

        function PartnerDock(props) {
          const sources = useSessionSources(props);
          const sourcesRef = React.useRef(sources);
          sourcesRef.current = sources;
          const { settings: light } = useLightStore();
          const [rows, setRows] = React.useState(() => readPartners(sources));
          const [layout, setLayout] = React.useState(loadLayout);
          const [notice, setNotice] = React.useState('');
          const [boxDragging, setBoxDragging] = React.useState(false);
          const conf = useRemote();
          const boxDrag = React.useRef(null);

          React.useEffect(() => {
            let alive = true;
            const load = async () => {
              try {
                const response = await fetch('/call-panel/available', { cache: 'no-store' });
                if (!response.ok) {
                  if (alive) setRemote({ restAvailable: null });
                  return;
                }
                const data = await response.json();
                if (!alive) return;
                setRemote({
                  partners: Array.isArray(data.partners) ? data.partners : [],
                  liuyanben: data.liuyanben === true,
                  openableLabel:
                    typeof data.openableLabel === 'string' ? data.openableLabel : '',
                  sound: typeof data.sound === 'string' ? data.sound : '',
                  customAudio: data.customAudio === true,
                  restAvailable:
                    data.restAvailable === true
                      ? true
                      : data.restAvailable === false
                        ? false
                        : null,
                });
              } catch {
                // 旧宿主没有这条路由：标记 ready，按安全默认显示；别一直空着。
                if (alive) setRemote({ restAvailable: null });
              }
            };
            load();
            const retry = window.setTimeout(load, 3000);
            return () => {
              alive = false;
              window.clearTimeout(retry);
            };
          }, []);
          const visible = useDockVisible();

          const openLiuyanben = async () => {
            try {
              const response = await fetch('/call-panel/open?key=liuyanben', {
                cache: 'no-store',
              });
              if (!response.ok) {
                let detail = '';
                try {
                  const data = await response.json();
                  detail = typeof data.error === 'string' ? data.error : '';
                } catch {
                  detail = '';
                }
                setNotice(detail === 'no such route' ? '宿主还是旧版' : `打不开(${response.status})`);
                window.setTimeout(() => setNotice(''), 4000);
              }
            } catch {
              setNotice('连不上宿主');
              window.setTimeout(() => setNotice(''), 4000);
            }
          };

          React.useEffect(() => {
            saveLayout(layout);
          }, [layout]);

          React.useEffect(() => {
            let alive = true;
            const tick = () => {
              if (alive) setRows(readPartners(sourcesRef.current));
            };
            tick();
            const timer = window.setInterval(tick, POLL_MS);
            return () => {
              alive = false;
              window.clearInterval(timer);
            };
          }, []);

          // 配置到了以后立刻按名字/颜色重排一次，不等下一个 2 秒。
          React.useEffect(() => {
            if (conf.ready) setRows(readPartners(sourcesRef.current));
          }, [conf.ready]);

          const boxWidth = PAD * 2 + BOX_COLS * (CHIP + GAP) - GAP;

          // 箱里只放“当前会话、且没被拖出去”的方块；顺序按保存的 order，
          // 新会话自动补到末尾。箱子的宽高只跟这里面的数量有关。
          // 只有勾选的会话才是灯；归档的默认不显示，除非在设置里打开并勾选。
          const lamps = rows.filter((person) => isLampShown(person, light));
          const liveIds = new Set(lamps.map((row) => row.id));
          const basePlaced = [];
          const placedSet = new Set();
          for (const id of layout.order) {
            if (!liveIds.has(id) || layout.free[id] || placedSet.has(id)) continue;
            placedSet.add(id);
            basePlaced.push(id);
          }
          for (const row of lamps) {
            if (placedSet.has(row.id) || layout.free[row.id]) continue;
            placedSet.add(row.id);
            basePlaced.push(row.id);
          }

          // C：亮灯按“最近亮起”排最前；同时间/不亮时保持手动顺序。
          const byId = new Map(lamps.map((person) => [person.id, person]));
          const baseIndex = new Map(basePlaced.map((id, index) => [id, index]));
          const placed = light.litFirst
            ? basePlaced.slice().sort((a, b) => {
                const ua = byId.get(a)?.unread === true ? 1 : 0;
                const ub = byId.get(b)?.unread === true ? 1 : 0;
                if (ua !== ub) return ub - ua;
                if (ua) {
                  const ta = byId.get(a)?.litAt || 0;
                  const tb = byId.get(b)?.litAt || 0;
                  if (ta !== tb) return tb - ta;
                }
                return (baseIndex.get(a) ?? 0) - (baseIndex.get(b) ?? 0);
              })
            : basePlaced;

          const rowsInBox = Math.max(1, Math.ceil(placed.length / BOX_COLS));
          const boxHeight = PAD * 2 + rowsInBox * (CHIP + GAP) - GAP;

          // 两枚按钮摞起来 = 一排灯的高度（50px）；灯箱更高时也贴着顶。
          const railTop = layout.box.y;

          const slotOf = (index) => ({
            x: layout.box.x + PAD + (index % BOX_COLS) * (CHIP + GAP),
            y: layout.box.y + PAD + Math.floor(index / BOX_COLS) * (CHIP + GAP),
          });

          const clampFree = (point) => ({
            x: Math.min(Math.max(0, window.innerWidth - CHIP), Math.max(0, Number(point.x) || 0)),
            y: Math.min(Math.max(0, window.innerHeight - CHIP), Math.max(0, Number(point.y) || 0)),
          });

          const posOf = (id) => {
            const orderIndex = placed.indexOf(id);
            if (orderIndex >= 0) return slotOf(orderIndex);
            const saved = layout.free[id];
            if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
              return clampFree(saved);
            }
            return clampFree({ x: 14, y: 230 });
          };

          const drop = (id, point) => {
            const inside =
              point.x + CHIP / 2 >= layout.box.x &&
              point.x + CHIP / 2 <= layout.box.x + boxWidth &&
              point.y + CHIP / 2 >= layout.box.y &&
              point.y + CHIP / 2 <= layout.box.y + boxHeight;

            setLayout((current) => {
              if (!inside) {
                const free = { ...current.free, [id]: clampFree(point) };
                const order = light.litFirst
                  ? current.order.filter((entry) => entry !== id)
                  : placed.filter((entry) => entry !== id);
                return { ...current, order, free };
              }
              if (light.litFirst) {
                // C：灯箱里的顺序由“最近亮起”算，不拿拖拽改写手动顺序；
                // 从箱外拖回来时，只把它补进手动顺序。
                const free = { ...current.free };
                delete free[id];
                const order = current.order.includes(id)
                  ? current.order
                  : [...current.order, id];
                return { ...current, order, free };
              }
              const others = placed.filter((entry) => entry !== id);
              const centerX = point.x + CHIP / 2;
              const centerY = point.y + CHIP / 2;
              const col = Math.max(
                0,
                Math.min(BOX_COLS - 1, Math.floor((centerX - current.box.x - PAD) / (CHIP + GAP))),
              );
              const row = Math.max(
                0,
                Math.floor((centerY - current.box.y - PAD) / (CHIP + GAP)),
              );
              const index = Math.min(others.length, row * BOX_COLS + col);
              const order = [...others.slice(0, index), id, ...others.slice(index)];
              const free = { ...current.free };
              delete free[id];
              return { ...current, order, free };
            });
          };

          const onBoxPointerDown = (event) => {
            if (event.button !== 0) return;
            event.stopPropagation();
            setBoxDragging(true);
            boxDrag.current = {
              dx: event.clientX - layout.box.x,
              dy: event.clientY - layout.box.y,
            };
            if (typeof event.currentTarget.setPointerCapture === 'function') {
              event.currentTarget.setPointerCapture(event.pointerId);
            }
          };

          const onBoxPointerMove = (event) => {
            const current = boxDrag.current;
            if (!current) return;
            setLayout((state) => ({
              ...state,
              box: {
                x: Math.min(
                  Math.max(0, window.innerWidth - boxWidth),
                  Math.max(0, event.clientX - current.dx),
                ),
                y: Math.min(
                  Math.max(0, window.innerHeight - boxHeight),
                  Math.max(0, event.clientY - current.dy),
                ),
              },
            }));
          };

          const onBoxPointerUp = () => {
            boxDrag.current = null;
            setBoxDragging(false);
            setLayout((state) => ({
              ...state,
              box: snapPoint(state.box.x, state.box.y, boxWidth, boxHeight),
            }));
          };

          const open = (sessionId) => {
            if (!sessionId) return;
            try {
              const workspace = ctx.get('uiWorkspace');
              if (workspace && typeof workspace.openSession === 'function') {
                void workspace.openSession(sessionId);
              }
            } catch {
              // No workspace service on this surface.
            }
          };

          /** 把所有被拖出去的灯收回灯箱（勾选状态不变）。 */
          const homeAll = () => setLayout((state) => ({ ...state, free: {} }));

          // 配置没到之前先不画方块：避免“先闪 9 个、再缩成 7 个”。Hooks 都必须在上面。
          if (!conf.ready) return null;
          if (!visible) return null;

          return h(
            'div',
            null,
            h('div', {
              onPointerDown: onBoxPointerDown,
              onPointerMove: onBoxPointerMove,
              onPointerUp: onBoxPointerUp,
              onPointerCancel: onBoxPointerUp,
              title: '把小方块拖进来排队',
              style: {
                position: 'fixed',
                left: layout.box.x,
                top: layout.box.y,
                width: boxWidth,
                height: boxHeight,
                boxSizing: 'border-box',
                borderRadius: 12,
                border: '1px dashed rgba(128,128,128,0.4)',
                background: 'transparent',
                cursor: 'grab',
                touchAction: 'none',
                userSelect: 'none',
                WebkitAppRegion: 'no-drag',
                pointerEvents: 'auto',
                zIndex: 2147481900,
                transition: 'width 160ms ease, height 160ms ease',
              },
            }),
            h(
              'button',
              {
                key: 'home',
                type: 'button',
                title: '把所有灯收回灯箱',
                onClick: homeAll,
                style: {
                  position: 'fixed',
                  left: layout.box.x + boxWidth + 6,
                  top: railTop,
                  width: RAIL_WIDTH,
                  height: RAIL_HEIGHT,
                  boxSizing: 'border-box',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '0 6px',
                  borderRadius: 8,
                  border: '1px dashed rgba(128,128,128,0.4)',
                  background: 'transparent',
                  color: 'var(--dsw-alias-label-secondary, #6b6b6b)',
                  fontSize: 11,
                  lineHeight: 1,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  font: 'inherit',
                  WebkitAppRegion: 'no-drag',
                  pointerEvents: 'auto',
                  zIndex: 2147481900,
                },
              },
              '回家',
            ),
            h(
              'button',
              {
                key: 'liuyanben',
                type: 'button',
                title: conf.liuyanben
                  ? notice || `打开${conf.openableLabel || '文件'}`
                  : '这个工作区没有可打开的入口',
                onClick: conf.liuyanben ? openLiuyanben : undefined,
                style: {
                  position: 'fixed',
                  display: conf.liuyanben ? 'flex' : 'none',
                  left: layout.box.x + boxWidth + 6,
                  top: railTop + RAIL_HEIGHT + RAIL_GAP,
                  width: RAIL_WIDTH,
                  height: RAIL_HEIGHT,
                  boxSizing: 'border-box',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '0 4px',
                  overflow: 'hidden',
                  borderRadius: 8,
                  border: '1px dashed rgba(128,128,128,0.4)',
                  background: 'transparent',
                  color: 'var(--dsw-alias-label-secondary, #6b6b6b)',
                  fontSize: 10.5,
                  lineHeight: 1,
                  cursor: conf.liuyanben ? 'pointer' : 'default',
                  whiteSpace: 'nowrap',
                  font: 'inherit',
                  WebkitAppRegion: 'no-drag',
                  pointerEvents: 'auto',
                  zIndex: 2147481900,
                },
              },
              notice || conf.openableLabel,
            ),
            lamps.map((person) =>
              h(PartnerChip, {
                key: person.id,
                person: {
                  ...person,
                  color:
                    light.colors[person.id] ||
                    (person.partnerName ? light.colors[person.partnerName] : undefined) ||
                    light.colors[person.name] ||
                    person.color,
                  label:
                    light.labels[person.id] ||
                    (person.partnerName ? light.labels[person.partnerName] : undefined) ||
                    light.labels[person.name] ||
                    (person.partnerName || person.name).slice(0, 1),
                },
                pos: posOf(person.id),
                onDrop: drop,
                onOpen: open,
                moving: boxDragging,
              }),
            ),
          );
        }

        function LiangdengButton() {
          const visible = useDockVisible();
          return h(
            'div',
            {
              style: {
                position: 'relative',
                width: CHIP,
                height: CHIP,
                minWidth: CHIP,
                minHeight: CHIP,
                flex: 'none',
                flexShrink: 0,
                flexGrow: 0,
                margin: '8px 6px 10px 0',
              },
            },
            h(
              'button',
              {
                type: 'button',
                title: visible ? '收起灯牌' : '亮出灯牌',
                'aria-pressed': visible,
                onClick: () => setDockVisible(!visible),
                style: {
                  width: CHIP,
                  height: CHIP,
                  boxSizing: 'border-box',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: 0,
                  margin: 0,
                  borderRadius: 9,
                  border: `2px solid ${visible ? LAMP : LAMP_OFF}`,
                  background: visible ? LAMP : 'transparent',
                  color: visible ? '#fff' : LAMP_OFF,
                  font: 'inherit',
                  fontSize: 13,
                  fontWeight: 600,
                  lineHeight: 1,
                  opacity: visible ? 1 : 0.6,
                  cursor: 'pointer',
                  userSelect: 'none',
                  textShadow: visible ? '0 1px 1px rgba(0,0,0,0.35)' : 'none',
                  boxShadow: visible ? '0 0 10px rgba(217,164,65,0.45)' : 'none',
                  transition:
                    'background 120ms ease, color 120ms ease, border-color 120ms ease, opacity 120ms ease, box-shadow 120ms ease',
                },
              },
              '灯',
            ),
            h(
              'button',
              {
                type: 'button',
                title: '亮灯设置',
                onClick: (event) => {
                  event.stopPropagation();
                  event.preventDefault();
                  setSettingsOpen(true);
                },
                style: {
                  position: 'absolute',
                  right: -5,
                  top: -5,
                  width: 14,
                  height: 14,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: 0,
                  borderRadius: 7,
                  border: `1px solid ${visible ? LAMP : LAMP_OFF}`,
                  background: 'var(--dsw-alias-bg-elevated, #ffffff)',
                  color: visible ? LAMP : LAMP_OFF,
                  fontSize: 8,
                  lineHeight: 1,
                  cursor: 'pointer',
                  zIndex: 2,
                  userSelect: 'none',
                },
              },
              '⚙',
            ),
          );
        }

        ctx.slots.inject('sidebar.footer.action', () =>
          ctx.slots.register(
            {
              name: 'sidebar.footer.action',
              id: 'liangdeng-button',
              order: 4,
              label: () => '亮灯',
            },
            LiangdengButton,
          ),
        );

        ctx.slots.inject('shell.overlay', () =>
          ctx.slots.register(
            { name: 'shell.overlay', id: 'partner-dock', order: 970, label: () => '伙伴' },
            PartnerDock,
          ),
        );

        ctx.slots.inject('shell.overlay', () =>
          ctx.slots.register(
            { name: 'shell.overlay', id: 'call-panel-overlay', order: 980, label: () => '呼叫' },
            CallOverlay,
          ),
        );
      },
    };
  },
});
