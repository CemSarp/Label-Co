import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { createCampaign } from '../src/engine';
import { SalesScreen } from '../src/features/sales/SalesScreen';
import { ProductionScreen } from '../src/features/production/ProductionScreen';
import { PurchasingScreen } from '../src/features/purchasing/PurchasingScreen';
import { LogisticsScreen } from '../src/features/logistics/LogisticsScreen';
import { App } from '../src/App';

describe('UI Workbenches, Challenge Mode Isolation & Security Headers', () => {
  it('hides all advisor buttons in Challenge Mode across Sales, Production, Purchasing, and Logistics', () => {
    const { publicState } = createCampaign({
      totalTurns: 12,
      advisorMode: 'challenge',
      eventsEnabled: true,
      seed: 'CHALLENGE-UI',
    });

    const noop = () => {};

    const s = render(
      <SalesScreen
        gameState={publicState}
        drafts={{}}
        isLocked={false}
        busy={false}
        onDraftChange={noop}
        onLockDecision={noop}
        onUnlock={noop}
        onBack={noop}
      />
    );
    expect(s.queryByText('Apply')).not.toBeInTheDocument();
    expect(s.getAllByText('Hidden').length).toBeGreaterThanOrEqual(3);
    s.unmount();

    const p = render(
      <ProductionScreen
        gameState={publicState}
        drafts={{}}
        isLocked={false}
        busy={false}
        onDraftChange={noop}
        onLockDecision={noop}
        onUnlock={noop}
        onBack={noop}
      />
    );
    expect(p.queryByText('Suggest net MPS')).not.toBeInTheDocument();
    p.unmount();

    const pu = render(
      <PurchasingScreen
        gameState={publicState}
        drafts={{}}
        isLocked={false}
        busy={false}
        onDraftChange={noop}
        onLockDecision={noop}
        onUnlock={noop}
        onBack={noop}
      />
    );
    expect(pu.queryByText('Apply EOQ + ROP suggestion')).not.toBeInTheDocument();
    pu.unmount();

    const l = render(
      <LogisticsScreen
        gameState={publicState}
        isLocked={false}
        busy={false}
        onDraftChange={noop}
        onLockDecision={noop}
        onUnlock={noop}
        onBack={noop}
      />
    );
    expect(l.queryByText(/C-W \+ 2-Opt/i)).not.toBeInTheDocument();
    l.unmount();
  });

  it('provides student-friendly coaching (MissionBanner, ConceptHint popovers, progressive disclosure)', () => {
    const { publicState } = createCampaign({
      totalTurns: 12,
      advisorMode: 'guided',
      eventsEnabled: true,
      seed: 'GUIDED-UX',
    });
    const noop = () => {};

    render(
      <SalesScreen
        gameState={publicState}
        drafts={{}}
        isLocked={false}
        busy={false}
        onDraftChange={noop}
        onLockDecision={noop}
        onUnlock={noop}
        onBack={noop}
      />
    );

    // MissionBanner & Live Plan Impact visible
    expect(screen.getByText(/Sales Mission/i)).toBeInTheDocument();
    expect(screen.getByText(/Plan impact:/i)).toBeInTheDocument();
    expect(
      screen.getByLabelText(/Interactive price elasticity and contribution profit equilibrium curve/i)
    ).toBeInTheDocument();

    // ConceptHint ? popover opens plain-English IE explanation
    fireEvent.click(screen.getByRole('button', { name: /Explain Nonlinear Price Elasticity/i }));
    expect(screen.getByText(/Raising price increases profit per unit/i)).toBeInTheDocument();

    // Progressive disclosure hides smoothing sliders until toggled
    expect(screen.queryByText(/Level α =/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByText(/Tune smoothing parameters/i));
    expect(screen.getByText(/Level α =/i)).toBeInTheDocument();

    // Collapsible 3D panel hides/re-opens cleanly
    const hideBtn = screen.getByRole('button', { name: /Hide 3D/i });
    expect(hideBtn).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(hideBtn);
    const showBtn = screen.getByRole('button', { name: /Show 3D/i });
    expect(showBtn).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(showBtn);
    expect(screen.getByRole('button', { name: /Hide 3D/i })).toHaveAttribute('aria-expanded', 'true');
  });

  it('launches a Solo campaign from ModeSelectScreen and completes a round cleanly via AI Co-Pilot', async () => {
    render(<App />);
    expect(screen.getByText(/Run the whole chain from forecast to highway/i)).toBeInTheDocument();

    fireEvent.click(screen.getByText(/Start 12-round run/i));
    expect(screen.getByText(/Label & Co\. Operations Board/i)).toBeInTheDocument();

    // Open Sales workbench, verify Holt diagnostics, lock decision
    fireEvent.click(screen.getAllByText(/Open workbench/i)[0]);
    expect(screen.getByText(/Forecasting workbench/i)).toBeInTheDocument();
    fireEvent.click(screen.getByText(/Lock Round 2 Commercial Plan/i));

    // Back on board with 1 of 4 desks locked; finish remaining 3 via AI Co-Pilot
    expect(await screen.findByText(/1 of 4 active desks locked/i)).toBeInTheDocument();
    fireEvent.click(screen.getByText(/AI Co-Pilot finish remaining \(3\)/i));

    // Lands on Round Summary with causal attribution & P&L
    expect(await screen.findByText(/Executive Round Closing Ledger/i)).toBeInTheDocument();
    expect(screen.getByText(/Financial closing statement/i)).toBeInTheDocument();
  });

  it('enforces strict CSP without unsafe-eval and removes legacy CDN scripts', () => {
    const root = path.resolve(__dirname, '..');
    const vercel = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
    const headers = Object.fromEntries(
      vercel.headers[0].headers.map((h: { key: string; value: string }) => [h.key, h.value])
    );
    expect(headers['X-Frame-Options']).toBe('DENY');
    expect(headers['Strict-Transport-Security']).toContain('max-age=');
    expect(headers['Cross-Origin-Opener-Policy']).toBe('same-origin');
    expect(headers['Content-Security-Policy']).not.toContain('unsafe-eval');
    expect(headers['Content-Security-Policy']).not.toContain('cdn.tailwindcss.com');
    expect(headers['Content-Security-Policy']).not.toContain('*.googleapis.com');

    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    expect(html).not.toContain('babel.min.js');
    expect(html).not.toContain('cdn.tailwindcss.com');
    expect(html).toContain('/src/main.tsx');
  });
});
