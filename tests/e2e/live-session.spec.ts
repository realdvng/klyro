import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test } from '@playwright/test';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import type { Pool } from 'pg';
import { createApp } from '../../src/app.js';
import type { AppConfig } from '../../src/config/env.js';
import { runMigrations } from '../../src/db/migrator.js';
import { createPool } from '../../src/db/pool.js';
import { SessionRoomManager } from '../../src/modules/realtime/room-manager.js';

let container: StartedPostgreSqlContainer;
let pool: Pool;
let server: Server;
let roomManager: SessionRoomManager;
let baseUrl: string;

test.beforeAll(async () => {
  container = await new PostgreSqlContainer('postgres:16-alpine')
    .withDatabase('klyro_e2e')
    .withUsername('klyro')
    .withPassword('klyro')
    .start();

  const databaseUrl = container.getConnectionUri();
  pool = createPool(databaseUrl);
  await runMigrations(pool);

  const config: AppConfig = {
    NODE_ENV: 'test',
    PORT: 0,
    DATABASE_URL: databaseUrl,
    JWT_SECRET: 'playwright-e2e-test-secret-over-32-characters',
    JWT_EXPIRES_IN: '1h',
    PG_POOL_MAX: 10,
  };

  roomManager = new SessionRoomManager(60_000);
  const app = createApp(pool, config, roomManager);
  server = createServer(app);
  roomManager.attachToServer(server);

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

test.afterAll(async () => {
  await roomManager?.closeAll();
  await new Promise<void>((resolve) => {
    server?.close(() => resolve());
  });
  await pool?.end();
  await container?.stop();
});

test('full live session flow: presenter creates deck, participant joins by code, votes, refreshes, and sees live updates', async ({
  browser,
}) => {
  const presenterContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const participantContext = await browser.newContext({ viewport: { width: 390, height: 844 } });

  const presenterPage = await presenterContext.newPage();
  const participantPage = await participantContext.newPage();

  try {
    // 1. Presenter signs up and creates a presentation with 2 MCQ questions
    await presenterPage.goto(`${baseUrl}/presenter`);
    await presenterPage.click('#auth-toggle-btn');
    await presenterPage.fill('#auth-name', 'Prof. Ada');
    await presenterPage.fill('#auth-email', 'ada@klyro.app');
    await presenterPage.fill('#auth-password', 'Password123!');
    await presenterPage.click('#auth-submit-btn');

    await presenterPage.fill('#pres-title-input', 'E2E Live Architecture Quiz');
    await presenterPage.click('#create-pres-form button[type="submit"]');
    await expect(presenterPage.locator('#selected-pres-title')).toHaveText('E2E Live Architecture Quiz');

    // Add Question 1 & mark option A ("WebSockets") as correct for quiz leaderboard
    await presenterPage.fill('#q-prompt-input', 'Which protocol is full-duplex?');
    await presenterPage.fill('#opt-1-input', 'WebSockets');
    await presenterPage.fill('#opt-2-input', 'HTTP Polling');
    await presenterPage.click('#add-question-form button[type="submit"]');
    await expect(presenterPage.locator('#questions-list')).toContainText('Which protocol is full-duplex?');

    await presenterPage.locator('#questions-list .slide-thumb-card').first().click();
    await presenterPage.locator('#edit-options-list button[title="Mark as correct answer"]').first().click();
    await expect(
      presenterPage.locator('#edit-options-list button[title="Mark as correct answer"]').first(),
    ).toHaveClass(/btn-success/);
    await presenterPage.click('#new-slide-btn');

    // Add Question 2
    await presenterPage.fill('#q-prompt-input', 'Where is authoritative vote state stored?');
    await presenterPage.fill('#opt-1-input', 'PostgreSQL');
    await presenterPage.fill('#opt-2-input', 'LocalStorage');
    await presenterPage.click('#add-question-form button[type="submit"]');
    await expect(presenterPage.locator('#questions-list')).toContainText('Where is authoritative vote state stored?');

    // 2. Launch Live Session -> shows 6-char join code + QR image
    await presenterPage.click('#launch-session-btn');
    await expect(presenterPage.locator('#live-join-code')).toHaveText(
      /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{6}$/,
    );
    await expect(presenterPage.locator('#live-qr-img')).toHaveAttribute('src', /\/qr\.svg$/);
    const joinCode = (await presenterPage.locator('#live-join-code').textContent())!.trim();

    // 3. Participant lands on home page (/), enters code in hero join bar -> navigates to /join/:code & sets name
    await participantPage.goto(`${baseUrl}/`);
    await expect(participantPage.locator('.hero-title')).toContainText('Turn every room into a');
    await participantPage.fill('#landing-code-input', joinCode);
    await participantPage.click('#landing-join-form button[type="submit"]');
    await expect(participantPage).toHaveURL(new RegExp(`/join/${joinCode}$`));
    await expect(participantPage.locator('#waiting-view')).toBeVisible();
    await participantPage.fill('#waiting-name-input', 'Ada');
    await participantPage.click('#waiting-name-btn');
    await expect(participantPage.locator('#waiting-name-status')).toContainText('Ada');
    await expect(presenterPage.locator('#live-lobby-players')).toContainText('Ada');
    await expect(presenterPage.locator('#live-participant-count')).toHaveText('1 connected');

    // 4. Presenter starts session -> Participant immediately receives Q1
    await presenterPage.click('#ctrl-start-btn');
    await expect(participantPage.locator('#question-prompt')).toHaveText('Which protocol is full-duplex?');

    // 5. Participant votes for "WebSockets" -> Presenter live bar chart updates
    await participantPage.getByRole('button', { name: /WebSockets/ }).click();
    await expect(participantPage.getByRole('button', { name: /WebSockets/ })).toHaveClass(/selected/);
    await expect(presenterPage.locator('#live-total-votes')).toHaveText('1 vote');
    await expect(presenterPage.locator('#live-chart')).toContainText('WebSockets');
    await expect(presenterPage.locator('#live-chart')).toContainText('1 (100%)');

    // 6. Participant refreshes page -> reconnects & sees Q1 + prior selected vote
    await participantPage.reload();
    await expect(participantPage.locator('#question-prompt')).toHaveText('Which protocol is full-duplex?');
    await expect(participantPage.getByRole('button', { name: /WebSockets/ })).toHaveClass(/selected/);

    // 7. Presenter closes voting & reveals Quiz Leaderboard -> shows Ada with points
    await presenterPage.click('#ctrl-lock-btn');
    await expect(participantPage.locator('#session-status-badge')).toHaveText('Voting Closed');
    await expect(participantPage.getByRole('button', { name: /WebSockets/ })).toBeDisabled();
    await expect(participantPage.locator('#vote-status-msg')).toContainText('Correct answer!');

    await presenterPage.click('#dock-leaderboard-btn');
    await expect(presenterPage.locator('#live-leaderboard-view')).toBeVisible();
    await expect(presenterPage.locator('#live-podium-grid')).toContainText('Ada');
    await expect(participantPage.locator('#participant-leaderboard')).toBeVisible();
    await expect(participantPage.locator('#participant-leaderboard-list')).toContainText('Ada');

    // 8. Presenter advances to Q2 -> Participant votes for "PostgreSQL"
    await presenterPage.click('#ctrl-next-btn');
    await expect(participantPage.locator('#question-prompt')).toHaveText('Where is authoritative vote state stored?');
    await participantPage.getByRole('button', { name: /PostgreSQL/ }).click();
    await expect(presenterPage.locator('#live-chart')).toContainText('PostgreSQL');
    await expect(presenterPage.locator('#live-chart')).toContainText('1 (100%)');

    // 9. Presenter ends session -> Participant sees Session Ended
    await presenterPage.click('#ctrl-end-btn');
    await expect(participantPage.locator('#ended-view')).toBeVisible();

    // 10. Presenter returns to Studio and inspects Results tab
    await presenterPage.click('#back-to-decks-btn');
    await presenterPage.click('#tab-results-btn');
    await expect(presenterPage.locator('#results-session-count')).toHaveText('1');
    await presenterPage.locator('#past-sessions-list button', { hasText: 'View Results' }).click();
    await expect(presenterPage.locator('#past-session-detail')).toBeVisible();
    await expect(presenterPage.locator('#past-session-vchart')).toContainText('WebSockets');
  } finally {
    await presenterContext.close();
    await participantContext.close();
  }
});
