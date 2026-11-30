import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';

function setupDomStubs({
  reducedMotion = false,
  width = 1440,
}: {
  reducedMotion?: boolean;
  width?: number;
} = {}) {
  Object.defineProperty(window, 'innerWidth', {
    writable: true,
    configurable: true,
    value: width,
  });

  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: query.includes('prefers-reduced-motion') ? reducedMotion : false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  });

  if (!('ResizeObserver' in window)) {
    class MockResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    Object.defineProperty(window, 'ResizeObserver', {
      writable: true,
      value: MockResizeObserver,
    });
  }

  class MockIntersectionObserver {
    private cb: IntersectionObserverCallback;
    constructor(cb: IntersectionObserverCallback) {
      this.cb = cb;
    }
    observe(target: Element) {
      this.cb(
        [{ isIntersecting: true, target } as IntersectionObserverEntry],
        this as unknown as IntersectionObserver,
      );
    }
    unobserve() {}
    disconnect() {}
  }
  Object.defineProperty(window, 'IntersectionObserver', {
    writable: true,
    value: MockIntersectionObserver,
  });

  Element.prototype.scrollIntoView = vi.fn();
  window.scrollTo = vi.fn();
}

afterEach(() => {
  vi.useRealTimers();
  cleanup();
});

describe('Phase V3-3 (Revised): Single Hero arrow, clean V3-2b scenes, and Gate zoom-to-login', () => {
  it('starts Rama in drawn-bow pose and switches to released pose with single arrow tip on bow trigger', async () => {
    setupDomStubs({ reducedMotion: false, width: 1440 });

    const { LandingPage } = await import('../src/landing/LandingPage');
    const { container } = render(<LandingPage />);

    expect(container.querySelectorAll('[data-arrow-tip="true"]')).toHaveLength(1);
    expect(container.querySelector('[data-hero-flying-arrow="true"]')).toBeNull();
    expect(container.querySelector('[data-mouse-trail="true"]')).toBeNull();

    const bowBtn = container.querySelector('[data-hero-bow-trigger="true"]') as HTMLButtonElement;
    expect(bowBtn).not.toBeNull();

    const ramaImg = () => container.querySelector('[data-prop="rama-ready"]') as HTMLImageElement;
    expect(ramaImg().getAttribute('src')).toBe('/landing/art/rama-draw.webp');
    expect(ramaImg().getAttribute('data-rama-pose')).toBe('draw');

    await act(async () => {
      fireEvent.keyDown(bowBtn, { key: 'Enter' });
    });
    expect(ramaImg().getAttribute('src')).toBe('/landing/art/rama-ready.webp');
    expect(ramaImg().getAttribute('data-rama-pose')).toBe('ready');
    expect(container.querySelector('[data-hero-bow-trigger="true"]')).toBeNull();
  });

  it('switches Rama from drawn-bow to released pose and shoots immediately when visitor scrolls', async () => {
    setupDomStubs({ reducedMotion: false, width: 1440 });
    const { LandingPage } = await import('../src/landing/LandingPage');
    const { container } = render(<LandingPage />);

    const ramaImg = () => container.querySelector('[data-prop="rama-ready"]') as HTMLImageElement;
    expect(ramaImg().getAttribute('src')).toBe('/landing/art/rama-draw.webp');
    expect(container.querySelector('[data-hero-bow-trigger="true"]')).not.toBeNull();

    await act(async () => {
      fireEvent.wheel(window, { deltaY: 120 });
    });

    expect(ramaImg().getAttribute('src')).toBe('/landing/art/rama-ready.webp');
    expect(container.querySelector('[data-hero-bow-trigger="true"]')).toBeNull();
  });

  it('keeps sage & chariot visible, removes Kurukshetra wheel & floating boxes, and starts lotus closed', async () => {
    setupDomStubs({ reducedMotion: false, width: 1440 });
    const { LandingPage } = await import('../src/landing/LandingPage');
    const { container } = render(<LandingPage />);

    const sage = container.querySelector('[data-prop="sage"]') as HTMLElement;
    const chariot = container.querySelector('[data-prop="chariot"]') as HTMLElement;
    expect(sage.className).not.toContain('opacity-0');
    expect(chariot.className).not.toContain('opacity-0');

    expect(container.querySelector('[data-prop="wheel"]')).toBeNull();
    expect(container.querySelector('[data-kurukshetra-torches]')).toBeNull();
    expect(container.querySelector('[data-dawn-scrolls]')).toBeNull();
    expect(container.querySelector('[data-alumni-diya]')).toBeNull();
    expect(container.querySelector('[data-step-card="gate"]')).toBeNull();

    const lotusBud = container.querySelector('[data-prop="lotus-bud"]') as HTMLElement;
    const lotusOpen = container.querySelector('[data-prop="lotus-open"]') as HTMLElement;
    expect(lotusBud.style.opacity).toBe('1');
    expect(lotusOpen.style.opacity).toBe('0');
  });

  it('removes sky buttons above Gate and fades in gateAuthSlot inside the doorway flash', async () => {
    setupDomStubs({ reducedMotion: false, width: 1440 });
    const { LandingPage } = await import('../src/landing/LandingPage');
    const { container } = render(
      <LandingPage gateAuthSlot={<div data-testid="embedded-auth">Real Auth Screen</div>} />,
    );

    const gateSection = container.querySelector('#scene-gate')!;
    expect(gateSection.querySelector('[data-step-card="gate"]')).toBeNull();
    expect(gateSection.querySelector('[data-waypoint-stop="5"]')).not.toBeNull();
    expect(gateSection.querySelector('[data-gate-flash="true"]')).not.toBeNull();

    const loginOverlay = gateSection.querySelector('[data-gate-login-overlay="true"]') as HTMLElement;
    expect(loginOverlay.style.opacity).toBe('0');
    expect(loginOverlay.textContent).toContain('Real Auth Screen');
    expect(loginOverlay.querySelector('img')?.getAttribute('src')).toBe(
      '/assets/aistudio/24506908-d5d7-4763-8b9b-3051f12b91ef_71482280.png',
    );
    expect(
      loginOverlay.querySelector('[data-gate-login-align="true"]')?.className,
    ).toContain('md:justify-end');
    const scrollWrap = loginOverlay.querySelector('[data-gate-login-scroll="true"]') as HTMLElement;
    expect(scrollWrap).not.toBeNull();
    expect(scrollWrap.hasAttribute('data-lenis-prevent')).toBe(false);
    expect(scrollWrap.className).toContain('overflow-y-auto');
    expect(scrollWrap.className).toContain('mt-16');
  });

  it('under reduced motion, shows open Gate doors and login screen immediately', async () => {
    setupDomStubs({ reducedMotion: true, width: 1440 });
    const { LandingPage } = await import('../src/landing/LandingPage');
    const { container } = render(
      <LandingPage gateAuthSlot={<div data-testid="embedded-auth">Real Auth Screen</div>} />,
    );

    const closedGate = container.querySelector('[data-gate-layer="closed"]') as HTMLElement;
    const openGate = container.querySelector('[data-gate-layer="open"]') as HTMLElement;
    const loginOverlay = container.querySelector('[data-gate-login-overlay="true"]') as HTMLElement;

    expect(closedGate.style.opacity).toBe('0');
    expect(openGate.style.opacity).toBe('1');
    expect(loginOverlay.style.opacity).toBe('1');
    expect(loginOverlay.style.pointerEvents).toBe('auto');
  });

  it('removes footer, uses updated Hero & Ashram copy, and wires Navbar Register + Log in buttons', async () => {
    setupDomStubs({ reducedMotion: false, width: 1440 });
    const onSelectGateMode = vi.fn();
    const { LandingPage } = await import('../src/landing/LandingPage');
    const { container } = render(<LandingPage onSelectGateMode={onSelectGateMode} />);

    expect(container.querySelector('footer')).toBeNull();
    expect(container.querySelector('#scene-hero')?.textContent).toContain(
      'From Alumini Experience to Student Success',
    );
    expect(container.querySelector('#heading-ashram')?.textContent).toBe('Find your guidance');

    const nav = container.querySelector('#navbar nav')!;
    const navButtons = Array.from(nav.querySelectorAll('button'));
    const registerBtn = navButtons.find((b) => b.textContent === 'Register')!;
    const loginBtn = navButtons.find((b) => b.textContent === 'Log in')!;
    expect(registerBtn).toBeDefined();
    expect(loginBtn).toBeDefined();

    fireEvent.click(registerBtn);
    expect(onSelectGateMode).toHaveBeenCalledWith('register');

    fireEvent.click(loginBtn);
    expect(onSelectGateMode).toHaveBeenCalledWith('login');

    const backdrop = container.querySelector('[data-gate-login-backdrop="true"]');
    expect(backdrop?.className).toContain('top-16');

    const hero = container.querySelector('#scene-hero')!;
    expect(hero.textContent).not.toContain('Follow the arrow');
    expect(hero.querySelector('#hero-heading')?.className).toContain('v3-hero-title');
    expect(nav.querySelector('a')?.className).toContain('v3-brand-wordmark');
  });

  it('keeps Dawn Lake lotus closed in upper sky and blooms slightly before Stop 4', async () => {
    const { computeLotusBloomProgress } = await import(
      '../src/landing/components/ArrowsPathOverlay'
    );
    const totalLength = 3200;
    const stop4 = 0.82;

    // Arrow entering Dawn Lake sky stays at 0 (lotus closed)
    expect(computeLotusBloomProgress(0.72, stop4, totalLength)).toBe(0);
    // Arrow ~140px above Stop 4 remains closed
    expect(computeLotusBloomProgress(0.775, stop4, totalLength)).toBe(0);
    // Arrow approaching ~96px above Stop 4 has begun blooming
    const earlyBloom = computeLotusBloomProgress(0.79, stop4, totalLength);
    expect(earlyBloom).toBeGreaterThan(0.15);
    expect(earlyBloom).toBeLessThan(0.45);
    // Arrow near Stop 4 (~16px before) is nearly open
    const nearBloom = computeLotusBloomProgress(0.815, stop4, totalLength);
    expect(nearBloom).toBeGreaterThan(0.8);
    expect(nearBloom).toBeLessThan(1);
    // Arrow reaching Stop 4 completes the bloom
    expect(computeLotusBloomProgress(stop4, stop4, totalLength)).toBe(1);
    expect(computeLotusBloomProgress(0.92, stop4, totalLength)).toBe(1);
  });

  it('bends the arrow shaft along a curved SVG path and orients head and tail to curve tangents', async () => {
    const { computeCurvedArrowGeometry } = await import(
      '../src/landing/components/ArrowsPathOverlay'
    );
    const radius = 100;
    const totalLength = (Math.PI / 2) * radius;
    const quarterCircle = {
      getPointAtLength: (s: number) => {
        const theta = Math.max(0, Math.min(totalLength, s)) / radius;
        return {
          x: Math.sin(theta) * radius,
          y: radius - Math.cos(theta) * radius,
        };
      },
    };

    const pose = computeCurvedArrowGeometry(quarterCircle, totalLength, totalLength, 90, {
      x: 0,
      y: 0,
      angle: 0,
    });
    const coords = pose.shaftD
      .split(/[ML]\s*/)
      .filter(Boolean)
      .map((pair) => pair.trim().split(/\s+/).map(Number));
    expect(coords.length).toBe(9);
    // Midpoint should curve upward relative to straight chord between tail and shaft front
    const start = coords[0];
    const mid = coords[4];
    const end = coords[8];
    const chordY = (start[1] + end[1]) / 2;
    expect(mid[1]).toBeLessThan(chordY);
    expect(pose.headTransform).toContain('translate(100.0, 100.0)');
    expect(pose.tailTransform).not.toBe(pose.headTransform);
  });

  it('clicking "Join as alumni" opens Alumni registration directly', async () => {
    setupDomStubs({ reducedMotion: false, width: 1440 });
    const onOpenAuth = vi.fn();
    const { LandingPage } = await import('../src/landing/LandingPage');
    const { AuthScreen } = await import('../src/components/AuthScreen');
    const { container } = render(<LandingPage onOpenAuth={onOpenAuth} />);

    const dawnToggle = container.querySelector('[data-step-card="dawn-lake"] button') as HTMLButtonElement;
    expect(dawnToggle).not.toBeNull();
    fireEvent.click(dawnToggle);

    const joinAlumniBtn = Array.from(container.querySelectorAll('#scene-dawn-lake button')).find(
      (btn) => btn.textContent?.trim() === 'Join as alumini',
    ) as HTMLButtonElement;
    expect(joinAlumniBtn).toBeDefined();
    fireEvent.click(joinAlumniBtn);
    expect(onOpenAuth).toHaveBeenCalledWith('register', 'alumni');

    const authRender = render(
      <AuthScreen
        embedded
        dbHealth={null}
        bootstrapStatus={null}
        checkingConnection={false}
        onRetryHealth={async () => {}}
        onAuthenticated={() => {}}
        initialMode="register"
        initialRole="alumni"
      />,
    );
    expect(authRender.container.textContent).toContain('Alumini Registration');
  });

  it('requests and clears Google Workspace Forms OAuth token without Firebase', async () => {
    const {
      GOOGLE_FORMS_SCOPES,
      clearWorkspaceAccessToken,
      getWorkspaceAccessToken,
      requestGoogleFormsPermission,
    } = await import('../src/lib/googleWorkspace');

    clearWorkspaceAccessToken();
    expect(getWorkspaceAccessToken()).toBeNull();

    const requestAccessToken = vi.fn();
    let capturedScope = '';

    (window as unknown as { google?: unknown }).google = {
      accounts: {
        oauth2: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (resp: { access_token?: string }) => void;
          }) => {
            capturedScope = config.scope;
            return {
              requestAccessToken: () => {
                requestAccessToken();
                config.callback({ access_token: 'gis-test-token' });
              },
            };
          },
        },
      },
    };

    const token = await requestGoogleFormsPermission();
    expect(token).toBe('gis-test-token');
    expect(getWorkspaceAccessToken()).toBe('gis-test-token');
    expect(requestAccessToken).toHaveBeenCalledTimes(1);
    expect(capturedScope).toBe(GOOGLE_FORMS_SCOPES.join(' '));

    clearWorkspaceAccessToken();
    expect(getWorkspaceAccessToken()).toBeNull();
    delete (window as unknown as { google?: unknown }).google;
  });
});
