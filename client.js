window.__ModuleLoader__.load({
  id: 'dsh-organic-chem-review',
  factory(require) {
    const React = require('react');
    const ReactDOM = require('react-dom');
    const Primitives = require('@deepseek-ai/dsh-client-ui-primitives');
    const h = React.createElement;
    const NS = 'organicChemReview';

    const zh = {
      toggleLabel: '有机配图',
      toggleOnTip: '已开启：每次解答自动生成化学结构或机理图（点击关闭，或输入 /chem off）',
      toggleOffTip: '点击开启：有机化学问答自动生成结构与机理图（/chem on）',
      toggleAriaOn: '有机配图已开启，点击关闭',
      toggleAriaOff: '有机配图已关闭，点击开启',
      drawing: '正在生成化学图示…',
      cardTitle: '化学结构与机理图',
      zoom: '放大',
      openFile: '打开原图',
      openHtml: '打开讲义页',
      closePreview: '关闭预览',
      previewDialog: '化学图示放大预览',
      loadFailed: '图片加载失败，点击重试',
      offlineNotice: '示意简图（安装 RDKit 后可实时计算任意底物与电子流校验）'
    };

    const en = {
      toggleLabel: 'Chem Figures',
      toggleOnTip: 'Enabled: generate chemical structures or mechanisms on every answer (click to turn off, or /chem off)',
      toggleOffTip: 'Click to enable automatic chemical structure and mechanism diagrams (/chem on)',
      toggleAriaOn: 'Organic chemistry figures enabled, press to turn off',
      toggleAriaOff: 'Organic chemistry figures disabled, press to turn on',
      drawing: 'Rendering chemical diagram…',
      cardTitle: 'Chemical Diagram',
      zoom: 'Zoom',
      openFile: 'Open image',
      openHtml: 'Open study sheet',
      closePreview: 'Close preview',
      previewDialog: 'Chemical diagram preview',
      loadFailed: 'Failed to load diagram, click to retry',
      offlineNotice: 'Simplified scheme (install RDKit for arbitrary live structures and electron-flow checks)'
    };

    const STYLE_ID = 'dsh-organic-chem-review/styles';
    const CSS = `
.ocr-toggle {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 28px;
  padding: 0 10px;
  border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font-family: var(--dsw-font-family, inherit);
  font-size: 13px;
  font-weight: 500;
  line-height: 20px;
  cursor: pointer;
  user-select: none;
  white-space: nowrap;
  transition: background 0.14s ease, color 0.14s ease, border-color 0.14s ease;
}
.ocr-toggle:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-primary);
}
.ocr-toggle[aria-pressed="true"] {
  background: var(--dsw-alias-state-business-tertiary);
  color: var(--dsw-alias-state-business-primary);
  border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 34%, transparent);
}
.ocr-toggle[aria-pressed="true"]:hover:not(:disabled) {
  background: color-mix(in srgb, var(--dsw-alias-state-business-tertiary) 82%, var(--dsw-alias-state-business-primary));
}
.ocr-toggle:focus-visible {
  outline: 2px solid var(--dsw-alias-state-business-primary);
  outline-offset: 2px;
}
.ocr-toggle:disabled {
  opacity: 0.5;
  cursor: default;
}
.ocr-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
  flex-shrink: 0;
}
.ocr-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 6px 0 10px;
  max-width: 100%;
}
.ocr-running {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 26px;
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
}
.ocr-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.ocr-title-wrap {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  font-weight: 500;
}
.ocr-title-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ocr-controls {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.ocr-tabs {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 2px;
  border-radius: 8px;
  background: var(--dsw-alias-bg-module-platform);
}
.ocr-tab {
  border: 0;
  background: transparent;
  color: var(--dsw-alias-label-tertiary);
  font-family: inherit;
  font-size: 12px;
  line-height: 18px;
  padding: 3px 9px;
  border-radius: 6px;
  cursor: pointer;
}
.ocr-tab[aria-selected="true"] {
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  font-weight: 500;
}
.ocr-btn {
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-secondary);
  font-family: inherit;
  font-size: 12px;
  line-height: 18px;
  padding: 3px 9px;
  border-radius: 7px;
  cursor: pointer;
}
.ocr-btn:hover {
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-primary);
}
.ocr-well {
  background: #ffffff;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 12px;
  padding: 14px 16px;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow-x: auto;
  cursor: zoom-in;
}
.ocr-well img {
  display: block;
  max-width: 100%;
  max-height: 540px;
  width: auto;
  height: auto;
  object-fit: contain;
}
.ocr-notice {
  color: var(--dsw-alias-label-tertiary);
  font-size: 12px;
  line-height: 18px;
}
.ocr-error {
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 36%, transparent);
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-state-error-primary);
  border-radius: 10px;
  padding: 8px 12px;
  font-size: 12px;
  line-height: 18px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.ocr-lightbox {
  position: fixed;
  inset: 0;
  z-index: 1100;
  display: grid;
  place-items: center;
  padding: 32px;
}
.ocr-lightbox-mask {
  position: absolute;
  inset: 0;
  background: var(--dsw-alias-bg-mask-1, rgba(0, 0, 0, 0.58));
  backdrop-filter: blur(6px);
}
.ocr-lightbox-img {
  position: relative;
  z-index: 1;
  background: #ffffff;
  padding: 18px;
  border-radius: 14px;
  max-width: min(96vw, 1560px);
  max-height: calc(100vh - 72px);
  object-fit: contain;
  box-shadow: 0 18px 60px rgba(0, 0, 0, 0.28);
}
.ocr-lightbox-close {
  position: fixed;
  top: 20px;
  right: 20px;
  z-index: 2;
  width: 36px;
  height: 36px;
  border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  cursor: pointer;
  display: grid;
  place-items: center;
  font-size: 16px;
}
@media (prefers-reduced-motion: reduce) {
  .ocr-toggle { transition: none; }
}
`;

    function ensureStyles() {
      if (typeof document === 'undefined') return;
      if (document.querySelector(`style[data-plugin-css="${STYLE_ID}"]`)) return;
      const tag = document.createElement('style');
      tag.dataset.plugin = 'dsh-organic-chem-review';
      tag.dataset.pluginCss = STYLE_ID;
      tag.textContent = CSS;
      document.head.appendChild(tag);
    }

    function BenzeneIcon({ size = 14 }) {
      return h(
        'svg',
        {
          viewBox: '0 0 24 24',
          width: size,
          height: size,
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.85,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': true
        },
        h('polygon', { points: '12 2.5 20.2 7.25 20.2 16.75 12 21.5 3.8 16.75 3.8 7.25 12 2.5' }),
        h('circle', { cx: 12, cy: 12, r: 4.3 })
      );
    }

    let rpcCaller = null;

    async function callApi(action, payload = {}) {
      const res = await fetch('api/organic-chem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, payload })
      });
      if (res.status === 404 && rpcCaller && typeof rpcCaller.call === 'function') {
        const rpcRes = await rpcCaller.call('/organic-chem', action, payload);
        if (!rpcRes?.ok) throw new Error(rpcRes?.error?.message || 'Request failed');
        return rpcRes.value;
      }
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || 'Request failed');
      return data.value;
    }

    const figureUrlCache = new Map();

    async function fetchFigureDataUrl(id) {
      if (figureUrlCache.has(id)) return figureUrlCache.get(id);
      const value = await callApi('figure', { id });
      if (!value?.dataUrl) throw new Error('Empty image data');
      figureUrlCache.set(id, value.dataUrl);
      if (figureUrlCache.size > 120) {
        const firstKey = figureUrlCache.keys().next().value;
        figureUrlCache.delete(firstKey);
      }
      return value.dataUrl;
    }

    function ComposerToggle({ sessionId, session, t }) {
      ensureStyles();
      const [enabled, setEnabled] = React.useState(false);
      const [ready, setReady] = React.useState(false);
      const [saving, setSaving] = React.useState(false);
      const timelineLen = session?.timeline?.length ?? 0;

      React.useEffect(() => {
        if (!sessionId) return;
        let alive = true;
        callApi('state', { sessionId })
          .then((v) => {
            if (!alive) return;
            setEnabled(Boolean(v.enabled));
            setReady(true);
          })
          .catch(() => {
            if (alive) setReady(true);
          });
        return () => {
          alive = false;
        };
      }, [sessionId, timelineLen]);

      const onToggle = React.useCallback(() => {
        if (!sessionId || saving) return;
        const next = !enabled;
        setSaving(true);
        setEnabled(next);
        callApi('setSession', { sessionId, enabled: next })
          .then((v) => {
            setEnabled(Boolean(v.enabled));
          })
          .catch(() => {
            setEnabled(!next);
          })
          .finally(() => {
            setSaving(false);
          });
      }, [sessionId, enabled, saving]);

      const tip = enabled ? t('toggleOnTip') : t('toggleOffTip');
      const button = h(
        'button',
        {
          type: 'button',
          className: 'ocr-toggle',
          'data-organic-chem-toggle': true,
          'aria-pressed': enabled,
          'aria-label': enabled ? t('toggleAriaOn') : t('toggleAriaOff'),
          disabled: !ready || saving,
          onClick: onToggle
        },
        h(BenzeneIcon, { size: 14 }),
        h('span', null, t('toggleLabel')),
        enabled ? h('i', { className: 'ocr-dot', 'aria-hidden': true }) : null
      );

      if (Primitives?.Tooltip) {
        return h(Primitives.Tooltip, { label: tip, side: 'top', delayMs: 400 }, button);
      }
      return h('span', { title: tip }, button);
    }

    function parseCallTitle(block, fallback) {
      const settled = 'kind' in block;
      const raw = (settled ? block.call?.argsRaw : block.argsRaw) || '';
      if (!raw) return fallback;
      try {
        const parsed = JSON.parse(raw);
        if (typeof parsed?.title === 'string' && parsed.title.trim()) return parsed.title.trim();
        if (typeof parsed?.example === 'string') return parsed.example;
      } catch {
        // Streaming JSON args not complete yet
      }
      return fallback;
    }

    function Lightbox({ src, alt, closeLabel, dialogLabel, onClose }) {
      React.useEffect(() => {
        const onKey = (e) => {
          if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
      }, [onClose]);

      return ReactDOM.createPortal(
        h(
          'div',
          { className: 'ocr-lightbox', role: 'dialog', 'aria-modal': 'true', 'aria-label': dialogLabel },
          h('div', { className: 'ocr-lightbox-mask', onMouseDown: onClose, 'aria-hidden': true }),
          h('img', { className: 'ocr-lightbox-img', src, alt }),
          h(
            'button',
            {
              type: 'button',
              className: 'ocr-lightbox-close',
              'aria-label': closeLabel,
              onClick: onClose
            },
            '×'
          )
        ),
        document.body
      );
    }

    function FigureCard({ block, openFile, t }) {
      ensureStyles();
      const settled = 'kind' in block;
      const fallbackTitle = parseCallTitle(block, t('cardTitle'));
      const meta = settled && !block.isError && typeof block.meta === 'object' && block.meta !== null ? block.meta : null;
      const figures = Array.isArray(meta?.figures) ? meta.figures : [];

      const [activeIdx, setActiveIdx] = React.useState(0);
      const [imgSrc, setImgSrc] = React.useState(null);
      const [loadErr, setLoadErr] = React.useState(false);
      const [retryTick, setRetryTick] = React.useState(0);
      const [zoomOpen, setZoomOpen] = React.useState(false);

      const safeIdx = activeIdx < figures.length ? activeIdx : 0;
      const currentFig = figures[safeIdx] || null;

      React.useEffect(() => {
        if (!currentFig?.id) {
          setImgSrc(null);
          return;
        }
        let alive = true;
        setLoadErr(false);
        fetchFigureDataUrl(currentFig.id)
          .then((url) => {
            if (alive) setImgSrc(url);
          })
          .catch(() => {
            if (alive) setLoadErr(true);
          });
        return () => {
          alive = false;
        };
      }, [currentFig?.id, retryTick]);

      if (!settled) {
        return h(
          'div',
          { className: 'ocr-running', 'data-organic-chem-card': 'running' },
          h(BenzeneIcon, { size: 14 }),
          h('span', null, `${t('drawing')} ${fallbackTitle}`)
        );
      }

      if (block.isError) {
        const errText = Array.isArray(block.content)
          ? block.content.map((c) => (c.type === 'text' ? c.text : '')).join('\n').trim()
          : block.error?.code || 'Error';
        return h('div', { className: 'ocr-error', role: 'status' }, errText || t('loadFailed'));
      }

      if (!currentFig) return null;

      const title = meta?.title || fallbackTitle;

      return h(
        'div',
        { className: 'ocr-card', 'data-organic-chem-card': 'ready' },
        h(
          'div',
          { className: 'ocr-header' },
          h(
            'div',
            { className: 'ocr-title-wrap' },
            h(BenzeneIcon, { size: 14 }),
            h('span', { className: 'ocr-title-text', title }, title)
          ),
          h(
            'div',
            { className: 'ocr-controls' },
            figures.length > 1
              ? h(
                  'div',
                  { className: 'ocr-tabs', role: 'tablist' },
                  ...figures.map((fig, idx) =>
                    h(
                      'button',
                      {
                        key: fig.id,
                        type: 'button',
                        role: 'tab',
                        className: 'ocr-tab',
                        'aria-selected': idx === safeIdx,
                        onClick: () => setActiveIdx(idx)
                      },
                      fig.label || `#${idx + 1}`
                    )
                  )
                )
              : null,
            imgSrc
              ? h(
                  'button',
                  { type: 'button', className: 'ocr-btn', onClick: () => setZoomOpen(true) },
                  t('zoom')
                )
              : null,
            currentFig.filePath && typeof openFile === 'function'
              ? h(
                  'button',
                  { type: 'button', className: 'ocr-btn', onClick: () => openFile(currentFig.filePath) },
                  t('openFile')
                )
              : null,
            meta?.htmlPath && typeof openFile === 'function'
              ? h(
                  'button',
                  { type: 'button', className: 'ocr-btn', onClick: () => openFile(meta.htmlPath) },
                  t('openHtml')
                )
              : null
          )
        ),
        loadErr
          ? h(
              'button',
              {
                type: 'button',
                className: 'ocr-btn',
                onClick: () => setRetryTick((n) => n + 1)
              },
              t('loadFailed')
            )
          : h(
              'div',
              {
                className: 'ocr-well',
                onClick: () => {
                  if (imgSrc) setZoomOpen(true);
                },
                title: t('zoom')
              },
              imgSrc
                ? h('img', { src: imgSrc, alt: `${title} - ${currentFig.label || ''}` })
                : h('span', { className: 'ocr-notice' }, t('drawing'))
            ),
        meta?.notice ? h('div', { className: 'ocr-notice' }, meta.notice) : null,
        zoomOpen && imgSrc
          ? h(Lightbox, {
              src: imgSrc,
              alt: title,
              closeLabel: t('closePreview'),
              dialogLabel: t('previewDialog'),
              onClose: () => setZoomOpen(false)
            })
          : null
      );
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.inject?.(['connection'], (connCtx) => {
          if (typeof connCtx.connection?.rpc?.call === 'function') {
            rpcCaller = connCtx.connection.rpc;
          }
        });

        ctx.effect(() => ctx.locale.register(NS, { zh, en }));

        ctx.slots.inject('conversation.input.left', () =>
          ctx.slots.register(
            {
              name: 'conversation.input.left',
              id: 'organic-chem-review',
              order: 20,
              locale: NS
            },
            ComposerToggle
          )
        );

        ctx.slots.inject('tool.call.toolview', () =>
          ctx.slots.register(
            {
              name: 'tool.call.toolview',
              key: 'organic_chem_draw',
              locale: NS
            },
            FigureCard
          )
        );
      }
    };
  }
});
