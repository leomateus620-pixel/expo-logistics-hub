import { readFileSync, readdirSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

function source(path: string) {
  return readFileSync(resolve(path), 'utf8');
}

function implementationSources(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const absolute = join(directory, entry.name);
    if (entry.isDirectory()) {
      return entry.name === 'test' ? [] : implementationSources(absolute);
    }
    if (!['.ts', '.tsx'].includes(extname(entry.name))) return [];
    return /\.test\.tsx?$/.test(entry.name) ? [] : [absolute];
  });
}

describe('contrato de acesso: ecossistema direto e introdução embutida na contagem', () => {
  const app = source('src/routes/-app-routes.tsx');
  const portalPage = source('src/pages/commissions/CommissionPortalPage.tsx');
  const portalRegistry = source('src/modules/portal/portalRegistry.ts');
  const sidebar = source('src/components/Sidebar.tsx');
  const logisticsLayout = source('src/components/Layout.tsx');
  const brand = source('src/components/brand/FenasojaBrand.tsx');
  const portalHero = source('src/components/portal/FenasojaPortalHero.tsx');
  const portalHistory = source('src/components/portal/FenasojaPortalHistory.tsx');
  const countdownCompact = source('src/components/countdown/OfficialCountdownCompact.tsx');
  const capabilities = source('src/features/alvorada/capabilities.ts');
  const alvoradaCss = source('src/features/alvorada/alvorada.css');
  const introCss = source('src/features/alvorada/alvorada-intro.css');
  const ecosystem = source('src/features/alvorada/FenasojaEcosystemExperience.tsx');
  const intro = source('src/features/alvorada/AlvoradaIntro.tsx');
  const introSession = source('src/features/alvorada/introSession.ts');
  const labels = source('src/features/alvorada/ecosystemLabels.ts');
  const allImplementation = implementationSources(resolve('src'))
    .map((file) => readFileSync(file, 'utf8'))
    .join('\n');
  const alvoradaImplementation = implementationSources(resolve('src/features/alvorada'))
    .map((file) => readFileSync(file, 'utf8'))
    .join('\n');

  it('expõe um único launcher no bloco de marca FENASOJA 2028 e abre o ecossistema diretamente', () => {
    expect(labels).toContain("ECOSYSTEM_OPEN_LABEL = 'Abrir Ecossistema Fenasoja'");
    expect(allImplementation.match(/aria-label=\{ECOSYSTEM_OPEN_LABEL\}/g)).toHaveLength(1);
    expect(allImplementation).not.toContain('Abrir O Nascer da Alvorada');
    expect(portalPage.match(/className="fenasoja-portal__alvorada-launcher"/g)).toHaveLength(1);
    expect(portalPage).toMatch(
      /<button[\s\S]*?className="fenasoja-portal__alvorada-launcher"[\s\S]*?<FenasojaPortalHistory released=\{historyReleased\} paused=\{ecosystemOpen\}[\s\S]*?<\/button>/,
    );
    expect(portalHistory.match(/<FenasojaBrand /g)).toHaveLength(1);
    expect(portalHistory).not.toMatch(/<button|<Link/);
    expect(portalPage).toContain('userPaused={historyUserPaused}');
    expect(portalPage).toContain("'Retomar faixa histórica' : 'Pausar faixa histórica'");
    expect(portalPage).toContain('aria-pressed={historyUserPaused}');
    expect(portalPage).toContain('aria-haspopup="dialog"');
    expect(portalPage).toContain('aria-expanded={ecosystemOpen}');
    expect(portalPage).toContain('onClick={openEcosystem}');
    // Opening the ecosystem ends any intro still playing in the countdown card.
    expect(portalPage).toMatch(/const openEcosystem = useCallback\(\(\) => \{[\s\S]*?dismissAlvoradaIntro\(\);/);
  });

  it('o diálogo do ecossistema não executa mais a sequência de planeta e alvorada', () => {
    expect(ecosystem).not.toMatch(/AlvoradaCanvas|HarvestBackdrop|AlvoradaBrandHero|@react-three|three/);
    expect(ecosystem).not.toMatch(/getAlvoradaWebGLTier|getAlvoradaQualityProfile|MasterTimeline/);
    expect(ecosystem).toContain('<OrganizationalEcosystem');
    expect(ecosystem).toContain('role="dialog"');
    expect(ecosystem).toContain('aria-modal="true"');
    expect(ecosystem).toContain('aria-label={ECOSYSTEM_DIALOG_LABEL}');
    expect(ecosystem).not.toMatch(/useNavigate|<Link|window\.location|history\./);
    expect(allImplementation).not.toContain('FenasojaAlvoradaExperience');
  });

  it('não cria rota, deep link, menu, atalho ou registry paralelo', () => {
    for (const sourceText of [app, portalRegistry, sidebar, logisticsLayout, brand]) {
      // The existing BOT icon uses /alvorada/*.png; an asset URL is not a public route.
      expect(sourceText).not.toMatch(/(?:to|href|path)\s*[:=]\s*["']\/(?:alvorada|o-nascer-da-alvorada)(?:[\/"'])/i);
      expect(sourceText).not.toContain('FenasojaEcosystemExperience');
    }
    expect(app).not.toMatch(/path=["'].*alvorada/i);
    expect(portalRegistry).not.toMatch(/alvorada/i);
    expect(brand).not.toMatch(/onClick|useNavigate|<Link|<button/);

    const featureConsumers = implementationSources(resolve('src'))
      .filter((file) => readFileSync(file, 'utf8').includes(
        "@/features/alvorada/FenasojaEcosystemExperience",
      ));
    expect(featureConsumers.map((file) => file.replaceAll('\\', '/'))).toEqual([
      expect.stringMatching(/src\/pages\/commissions\/CommissionPortalPage\.tsx$/),
    ]);
  });

  it('embute a introdução no card da contagem oficial sem substituir a contagem', () => {
    expect(source('src/routeTree.gen.ts')).toContain("fullPath: '/cronograma-eventos/contagem-oficial'");
    expect(portalPage).toMatch(/<FenasojaPortalHero\b[^>]*onIntroReleased=\{releaseHistory\}/);
    expect(portalPage).toContain('introSuppressed={ecosystemOpen}');
    expect(portalHero).toMatch(/presentation !== 'done'[\s\S]*?onIntroReleased\(\)/);
    expect(portalHero).toContain('<OfficialCountdownCompact concealed={introActive} canOpen={canOpenCountdown} />');
    expect(portalHero).toContain("const loadAlvoradaIntro = () => import('@/features/alvorada/AlvoradaIntro')");
    expect(portalHero).toContain('const AlvoradaIntro = lazy(loadAlvoradaIntro)');
    expect(portalHero).not.toMatch(/createPortal|role="dialog"|aria-modal/);
    expect(portalHero).toContain('Pular animação');
    // The countdown keeps its layout and clock while concealed: it is hidden,
    // never unmounted, so the card never jumps when the intro leaves.
    expect(countdownCompact).toContain('data-concealed={concealed || undefined}');
    expect(countdownCompact).toMatch(/concealed \? \(\{ inert: true \}/);
    expect(countdownCompact).toContain('useFenasojaCountdown');
    expect(countdownCompact).not.toMatch(/new Date\(['"]2028/);
    expect(intro).not.toMatch(/useNavigate|<Link|window\.location|history\.|createPortal/);
    expect(intro).not.toMatch(/'org-transition'|'org-ready'/);
  });

  it('não persiste o autoplay entre acessos e não usa a viewport dentro do card', () => {
    expect(introSession).not.toMatch(/localStorage|sessionStorage|document\.cookie|indexedDB/);
    expect(introCss).not.toMatch(/\d(vw|vh|svh|dvh|lvh)\b/);
    expect(introCss).toContain('container-type: size');
    expect(introCss).toContain('pointer-events: none');
    expect(intro).not.toMatch(/window\.innerWidth|window\.innerHeight/);
  });

  it('carrega a cena sob demanda e mantém o dataset urbano arquivado fora do runtime', () => {
    expect(portalPage).toContain(
      "const loadEcosystemExperience = () => import('@/features/alvorada/FenasojaEcosystemExperience')",
    );
    expect(portalPage).toContain('const FenasojaEcosystemExperience = lazy(loadEcosystemExperience)');
    expect(portalPage).toMatch(/<FenasojaEcosystemExperience\b[^>]*onComplete=\{closeEcosystem\}/);
    expect(portalPage).not.toMatch(/from '@\/features\/alvorada\/AlvoradaIntro'/);

    const shippedAssets = readdirSync(resolve('public/alvorada'));
    expect(shippedAssets).toContain('santa-rosa-city-v2.json');
    expect(capabilities).not.toContain("'/alvorada/santa-rosa-city-v2.json'");
    expect(shippedAssets).not.toContain('IMG_8957.jpeg');
    expect(shippedAssets).not.toContain('A13B1DEF-5041-4481-A578-F6CE0A44EAA7.png');
    expect(shippedAssets).not.toContain('39DA8852-B59F-4676-928D-EC0CD74917EE.png');
    expect(shippedAssets).not.toContain('AF1D2AF0-2CC5-467E-B1A1-6A108279BCCB.png');
    expect(shippedAssets).not.toContain('0317D251-1A8A-4036-91C2-8DF02808D0DC.png');
  });

  it('keeps a single full cinematic policy without changing global accessibility', () => {
    const globalCss = source('src/styles.css');
    const portalCss = source('src/styles/commission-portal.css');
    expect(globalCss).toContain('@media (prefers-reduced-motion: reduce)');
    expect(portalCss).toContain('@media (prefers-reduced-motion: reduce)');
    for (const css of [globalCss, portalCss]) {
      expect(css).toContain('[data-alvorada-motion="canonical"]');
      expect(css).toContain('animation-duration: 0.01ms !important');
    }
    expect(alvoradaCss).not.toContain('prefers-reduced-motion');
    expect(introCss).not.toContain('prefers-reduced-motion');
    expect(alvoradaCss).toContain('alvorada-overlay-enter 280ms');
    expect(alvoradaCss).toContain('alvorada-overlay-exit 400ms');
    expect(intro).not.toContain('reducedMotion');
    expect(source('src/features/alvorada/SceneController.tsx')).not.toContain('sampleReducedAlvorada');
    expect(portalHero).toContain('prefers-reduced-motion: reduce');
    expect(portalHero).toContain('data-alvorada-motion={ALVORADA_MOTION_MODE}');
  });
});
