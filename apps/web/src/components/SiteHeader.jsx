import { useEffect, useId, useRef } from 'react';
import { Check, Share2, Menu } from 'lucide-react';

/**
 * Adaptive navigation header with native Popover fallback for compact viewports
 * and hide-on-scroll behavior.
 */
export default function SiteHeader({ brandName, brandLogo, copiedLink, onCopyLink }) {
  const navMenuId = useId();
  const headerRef = useRef(null);
  const headerInnerRef = useRef(null);
  const navListRef = useRef(null);

  useEffect(() => {
    const header = headerRef.current;
    const inner = headerInnerRef.current;
    const menu = navListRef.current;
    if (!header || !inner || !menu) return;

    let lastHeaderWidth = 0;

    const updateNavLayout = () => {
      const currentWidth = header.clientWidth;
      const isCurrentlyWide = header.classList.contains('is-wide');
      if (!isCurrentlyWide && currentWidth <= lastHeaderWidth && lastHeaderWidth > 0) return;
      lastHeaderWidth = currentWidth;

      const wasOpen = !isCurrentlyWide && menu.matches(':popover-open');
      header.classList.add('is-measuring', 'is-wide');
      menu.removeAttribute('popover');

      const fits = inner.scrollWidth <= inner.clientWidth + 1;
      if (!fits) {
        header.classList.remove('is-wide');
        menu.setAttribute('popover', 'auto');
        if (wasOpen && typeof menu.showPopover === 'function') {
          try {
            menu.showPopover();
          } catch {
            // ignore resize race
          }
        }
      }

      requestAnimationFrame(() => header.classList.remove('is-measuring'));
    };

    updateNavLayout();
    const ro = new ResizeObserver(updateNavLayout);
    ro.observe(header);
    ro.observe(menu);

    let cleanupScroll = null;
    if (typeof CSS !== 'undefined' && !CSS.supports('container-type', 'scroll-state')) {
      let lastY = window.scrollY;
      const onScroll = () => {
        const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
        const y = Math.max(0, Math.min(window.scrollY, maxScroll));
        if (y === lastY) return;
        header.classList.toggle('is-hidden', y > lastY && y > header.offsetHeight);
        lastY = y;
      };
      window.addEventListener('scroll', onScroll, { passive: true });
      cleanupScroll = () => window.removeEventListener('scroll', onScroll);
    }

    return () => {
      ro.disconnect();
      if (cleanupScroll) cleanupScroll();
    };
  }, []);

  const closeMobileMenuIfOpen = () => {
    const menu = navListRef.current;
    if (menu && menu.hasAttribute('popover') && typeof menu.hidePopover === 'function') {
      try {
        menu.hidePopover();
      } catch {
        // noop
      }
    }
  };

  return (
    <header className="site-header" ref={headerRef}>
      <div className="site-header-inner" ref={headerInnerRef}>
        <a href="#inicio" className="site-brand" aria-label={`${brandName} — Inicio`}>
          <img src={brandLogo} alt="" width="42" height="42" className="site-brand-logo" />
          <span className="site-brand-text">
            <strong className="site-brand-name">{brandName}</strong>
            <span className="site-brand-meta">Hanga Roa · Rapa Nui</span>
          </span>
        </a>

        <nav className="site-nav" aria-label="Principal">
          <button
            type="button"
            className="nav-menu-trigger"
            {...{ popovertarget: navMenuId, popovertargetaction: 'toggle' }}
            aria-controls={navMenuId}
          >
            <Menu size={18} aria-hidden="true" />
            <span>Menú</span>
          </button>

          <ul id={navMenuId} ref={navListRef} className="site-nav-list" {...{ popover: 'auto' }}>
            <li><a href="#cabanas" onClick={closeMobileMenuIfOpen}>Cabañas</a></li>
            <li><a href="#movilidad" onClick={closeMobileMenuIfOpen}>Vehículos y Tours</a></li>
            <li><a href="#ubicacion" onClick={closeMobileMenuIfOpen}>Ubicación</a></li>
            <li><a href="#preguntas" onClick={closeMobileMenuIfOpen}>Preguntas</a></li>
            <li><a href="#contacto" onClick={closeMobileMenuIfOpen}>Contacto</a></li>
            <li className="nav-item-cta">
              <a href="#cotizador" className="nav-cta-link" onClick={closeMobileMenuIfOpen}>
                Consultar disponibilidad
              </a>
            </li>
          </ul>
        </nav>

        <button
          type="button"
          className="header-share-btn"
          onClick={onCopyLink}
          aria-label="Copiar enlace de esta página"
        >
          {copiedLink ? <Check size={16} aria-hidden="true" /> : <Share2 size={16} aria-hidden="true" />}
          <span>{copiedLink ? 'Copiado' : 'Compartir'}</span>
        </button>
      </div>
    </header>
  );
}
