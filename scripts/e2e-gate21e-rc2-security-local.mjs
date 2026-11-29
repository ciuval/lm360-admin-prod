/**
 * LoveMatch360 - Gate 2.1E RC2 targeted security E2E.
 * Docker LAB only. Synthetic accounts only.
 * Verifies suspension, existing sessions and terminal closure.
 * Suspension history and Realtime are reported separately.
 * Never print credentials, UUIDs, emails or message content.
 * Execute exclusively through the guarded local runner.
 */
import { randomBytes } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { assertLocalE2eUrl } from '../src/lib/localE2eSafety.js';
import { persistProfile } from '../src/lib/persistProfile.js';

if (process.env.LM360_GATE21_LOCAL_GUARD !== 'YES' ||
    process.env.LM360_REALTIME_LOCAL_GUARD !== 'YES' ||
    process.env.LM360_RC2_SECURITY_LOCAL_GUARD !== 'YES') {
  throw new Error('LOCAL_GUARD_REQUIRED');
}
const rawUrl = process.env.LM360_LOCAL_SUPABASE_URL;
if (rawUrl !== 'http://127.0.0.1:54321') throw new Error('WRONG_LOCAL_ENDPOINT');
const url = assertLocalE2eUrl(rawUrl);
const anonKey = process.env.LM360_LOCAL_SUPABASE_ANON_KEY;
const serviceKey = process.env.LM360_LOCAL_SUPABASE_SERVICE_ROLE_KEY;
if (!anonKey || !serviceKey) throw new Error('LOCAL_KEYS_REQUIRED');

const clientOptions = {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
};
const makeClient = (key) => createClient(url, key, clientOptions);
const admin = makeClient(serviceKey);
const actors = [];
const createdIds = [];
const activeChannels = [];
const qualities = ['affettuoso', 'affidabile', 'calmo', 'rispettoso', 'sincero'];
const room = {
  qualities_offered: qualities,
  qualities_sought: qualities,
  imperfections: [],
  imperfections_accepted: [],
};
let phase = 'PREFLIGHT';

const ok = (condition, code) => { if (!condition) throw new Error(code); };
const getData = (result, code) => {
  if (result?.error) throw new Error(code);
  return result?.data;
};
const pass = (code) => process.stdout.write(`PASS ${code}\n`);
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function until(predicate, code, timeoutMs = 10000) {
  const stopAt = Date.now() + timeoutMs;
  do {
    if (predicate()) return;
    await delay(75);
  } while (Date.now() < stopAt);
  throw new Error(code);
}

async function makeActor(code) {
  const client = makeClient(anonKey);
  actors.push(client);
  const email = `gate21e-rc2-${code}-${randomBytes(12).toString('hex')}@example.test`;
  const password = `LM360!gate21e-rc2-${randomBytes(24).toString('hex')}`;
  const signedUp = await client.auth.signUp({
    email,
    password,
    options: {
      data: {
        adult_attested: true,
        privacy_acknowledged: true,
        source: 'local_synthetic_gate21e_rc2',
      },
    },
  });
  const userId = signedUp.data?.user?.id;
  if (userId) createdIds.push(userId);
  getData(signedUp, 'LOCAL_SIGNUP_FAILED');
  ok(Boolean(userId), 'LOCAL_SIGNUP_ID_MISSING');
  if (!signedUp.data.session) {
    getData(await admin.auth.admin.updateUserById(userId, { email_confirm: true }),
      'LOCAL_CONFIRM_FAILED');
    getData(await client.auth.signInWithPassword({ email, password }),
      'LOCAL_LOGIN_FAILED');
  }
  const identity = getData(await client.auth.getUser(), 'LOCAL_IDENTITY_FAILED');
  ok(identity?.user?.id === userId, 'LOCAL_IDENTITY_MISMATCH');
  return { id: userId, client, email };
}

async function preparePair(a, b) {
  for (const actor of [a, b]) {
    const existing = getData(await actor.client.from('profili')
      .select('id').eq('id', actor.id).maybeSingle(), 'PROFILE_PREFLIGHT_FAILED');
    const saved = await persistProfile(actor.client, {
      userId: actor.id,
      profileExists: Boolean(existing),
      email: actor.email,
      name: 'Persona sintetica Gate 2.1C',
      bio: 'Profilo sintetico per collaudo Realtime locale.',
      interests: 'arte, lettura',
      photoUrl: null,
    });
    ok(saved?.id === actor.id, 'PROFILE_SETUP_FAILED');
    getData(await actor.client.from('stanze_360').upsert({
      user_id: actor.id,
      ...room,
    }, { onConflict: 'user_id' }), 'ROOM_SETUP_FAILED');
  }
  getData(await a.client.from('likes').insert({
    user_id: a.id, user_from: a.id, user_to: b.id,
  }), 'LIKE_A_FAILED');
  getData(await b.client.from('likes').insert({
    user_id: b.id, user_from: b.id, user_to: a.id,
  }), 'LIKE_B_FAILED');
  const allowedA = getData(await a.client.rpc('can_open_stanza', {
    target_user_id: b.id,
  }), 'BEFORE_ROOM_A_FAILED');
  const allowedB = getData(await b.client.rpc('can_open_stanza', {
    target_user_id: a.id,
  }), 'BEFORE_ROOM_B_FAILED');
  ok(allowedA === true && allowedB === true, 'BEFORE_ROOM_NOT_OPEN');
}

async function subscribe(actor, code, handler, filter) {
  const auth = getData(await actor.client.auth.getSession(), 'SESSION_CHECK_FAILED');
  ok(Boolean(auth?.session?.access_token) && auth.session.user?.id === actor.id,
    'AUTH_SESSION_INVALID');
  await actor.client.realtime.setAuth(auth.session.access_token);
  const name = `gate21e-rc2-${code}-${randomBytes(6).toString('hex')}`;
  const channel = actor.client.channel(name)
    .on('postgres_changes', {
      event: '*',
      schema: 'public',
      table: 'messaggi',
      ...(filter ? { filter } : {}),
    }, handler);
  activeChannels.push({ client: actor.client, channel });

  await new Promise((resolve, reject) => {
    let finished = false;
    let joined = false;
    let postgresReady = false;

    const timeout = setTimeout(
      () => finish(new Error('REALTIME_BACKEND_READY_TIMEOUT')),
      20000
    );

    function finish(error) {
      if (finished) return;
      finished = true;
      clearTimeout(timeout);
      if (error) reject(error); else resolve();
    }

    channel.on('system', '*', (payload) => {
      if (payload?.extension !== 'postgres_changes') return;

      if (payload?.status === 'ok') {
        postgresReady = true;
        if (joined) finish();
      } else if (
        payload?.status === 'error' ||
        payload?.status === 'timeout'
      ) {
        finish(new Error('REALTIME_BACKEND_SUBSCRIPTION_FAILED'));
      }
    });

    try {
      channel.subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          joined = true;
          if (postgresReady) finish();
        }

        if (
          status === 'CHANNEL_ERROR' ||
          status === 'TIMED_OUT' ||
          status === 'CLOSED'
        ) {
          finish(new Error('REALTIME_SUBSCRIBE_FAILED'));
        }
      });
    } catch {
      finish(new Error('REALTIME_SUBSCRIBE_FAILED'));
    }
  });
}

async function run() {
  phase = 'PREFLIGHT';

  for (const table of [
    'profili',
    'likes',
    'match_scores',
    'messaggi',
    'stanze_360',
    'relationship_controls',
  ]) {
    getData(await admin.from(table)
      .select('*', { count: 'exact', head: true }),
      'LOCAL_SCHEMA_ACCESS_FAILED');
  }

  pass('RC2_LOCAL_PREFLIGHT');

  phase = 'SYNTHETIC_ACCOUNTS';

  const a = await makeActor('a');
  const b = await makeActor('b');
  const outsider = await makeActor('outsider');

  await preparePair(a, b);

  pass('RC2_SYNTHETIC_MATCH_READY');

  const events = {
    aInsert: new Set(),
    bInsert: new Set(),
    aUpdate: 0,
    bUpdate: 0,
    outsider: 0,
  };

  let messageId = null;

  function observe(participant, payload) {
    const row = payload?.new;

    if (!row?.id ||
        row.mittente_id !== a.id ||
        row.destinatario_id !== b.id) return;

    if (payload.eventType === 'INSERT') {
      events[participant + 'Insert'].add(row.id);
    }

    if (payload.eventType === 'UPDATE' &&
        row.id === messageId) {
      events[participant + 'Update'] += 1;
    }
  }

  async function rpc(actor, name, args) {
    return getData(
      await actor.client.rpc(name, args),
      'TARGETED_RPC_ERROR'
    );
  }

  async function canOpen(actor, target) {
    return rpc(actor, 'can_open_stanza', {
      target_user_id: target.id,
    });
  }

  async function send(actor, target) {
    return rpc(actor, 'send_stanza_message', {
      target_user_id: target.id,
      message_content: 'RC2 synthetic security test',
    });
  }

  async function closureStatus(actor, target) {
    return rpc(actor, 'is_match_closed_gate21e', {
      target_user_id: target.id,
    });
  }

  async function history(actor) {
    return getData(
      await actor.client.from('messaggi')
        .select('id').eq('id', messageId),
      'HISTORY_QUERY_FAILED'
    );
  }

  async function setAccountStatus(actor, status) {
    ok(createdIds.includes(actor.id),
      'NON_SYNTHETIC_ACCOUNT_TARGET');

    const rows = getData(
      await admin.from('profili')
        .update({ status_account: status })
        .eq('id', actor.id)
        .select('id,status_account'),
      'ACCOUNT_STATUS_UPDATE_FAILED'
    );

    ok(
      rows?.length === 1 &&
      rows[0].id === actor.id &&
      rows[0].status_account === status,
      'ACCOUNT_STATUS_UPDATE_NOT_CONFIRMED'
    );
  }

  async function updateSyntheticMessage(read) {
    ok(Boolean(messageId), 'MESSAGE_ID_MISSING');

    const rows = getData(
      await admin.from('messaggi')
        .update({ letto: read })
        .eq('id', messageId)
        .eq('mittente_id', a.id)
        .eq('destinatario_id', b.id)
        .select('id,letto'),
      'SYNTHETIC_MESSAGE_UPDATE_FAILED'
    );

    ok(
      rows?.length === 1 &&
      rows[0].id === messageId &&
      rows[0].letto === read,
      'SYNTHETIC_MESSAGE_UPDATE_NOT_CONFIRMED'
    );
  }

  async function messageCount() {
    let total = 0;

    for (const [sender, receiver] of [[a,b],[b,a]]) {
      const response = await admin.from('messaggi')
        .select('id', { count: 'exact', head: true })
        .eq('mittente_id', sender.id)
        .eq('destinatario_id', receiver.id);

      getData(response, 'MESSAGE_COUNT_FAILED');

      ok(Number.isInteger(response.count),
        'MESSAGE_COUNT_UNAVAILABLE');

      total += response.count;
    }

    return total;
  }

  phase = 'REALTIME_SUBSCRIBE';

  await subscribe(
    a, 'sender',
    (payload) => observe('a', payload),
    `mittente_id=eq.${a.id}`
  );

  await subscribe(
    b, 'receiver',
    (payload) => observe('b', payload),
    `destinatario_id=eq.${b.id}`
  );

  await subscribe(outsider, 'outsider', (payload) => {
    const row = payload?.new;

    if (row?.mittente_id === a.id &&
        row?.destinatario_id === b.id) {
      events.outsider += 1;
    }
  });

  pass('RC2_REALTIME_SUBSCRIBED');

  phase = 'AUTHORIZED_BASELINE';

  ok(await canOpen(a,b) === true,
    'ACTIVE_CHAT_A_FAILED');

  ok(await canOpen(b,a) === true,
    'ACTIVE_CHAT_B_FAILED');

  ok(await closureStatus(a,b) === false,
    'INITIAL_CLOSURE_STATUS_INVALID');

  ok(await closureStatus(b,a) === false,
    'INITIAL_CLOSURE_STATUS_INVALID');

  ok(await send(a,b) === true,
    'AUTHORIZED_SEND_FAILED');

  const initial = getData(
    await b.client.from('messaggi')
      .select('id')
      .eq('mittente_id', a.id)
      .eq('destinatario_id', b.id),
    'AUTHORIZED_HISTORY_FAILED'
  );

  ok(initial?.length === 1 && Boolean(initial[0].id),
    'AUTHORIZED_MESSAGE_MISSING');

  messageId = initial[0].id;

  await until(
    () => events.aInsert.has(messageId) &&
          events.bInsert.has(messageId),
    'BILATERAL_REALTIME_INSERT_MISSING'
  );

  await updateSyntheticMessage(true);

  await until(
    () => events.aUpdate >= 1 &&
          events.bUpdate >= 1,
    'BILATERAL_REALTIME_UPDATE_MISSING'
  );

  await delay(1200);

  ok(events.aUpdate === 1 &&
     events.bUpdate === 1 &&
     events.outsider === 0,
     'REALTIME_BASELINE_INVALID');

  pass('RC2_BILATERAL_REALTIME_BASELINE');

  phase = 'ACCOUNT_SUSPENSION';

  const sessionA = getData(
    await a.client.auth.getSession(),
    'SESSION_A_CHECK_FAILED'
  );

  const sessionB = getData(
    await b.client.auth.getSession(),
    'SESSION_B_CHECK_FAILED'
  );

  ok(Boolean(sessionA?.session?.access_token) &&
     Boolean(sessionB?.session?.access_token),
     'ACTIVE_SESSIONS_MISSING');

  await setAccountStatus(b, 'sospeso');

  ok(await canOpen(a,b) === false,
    'SUSPENDED_TARGET_OPEN_ALLOWED');

  ok(await send(a,b) === false,
    'SUSPENDED_TARGET_SEND_ALLOWED');

  pass('RC2_SUSPENDED_TARGET_DENIED');

  ok(await canOpen(b,a) === false,
    'SUSPENDED_SENDER_OPEN_ALLOWED');

  ok(await send(b,a) === false,
    'SUSPENDED_SENDER_SEND_ALLOWED');

  pass('RC2_SUSPENDED_SENDER_DENIED');

  const afterSessionA = getData(
    await a.client.auth.getSession(),
    'SESSION_A_RECHECK_FAILED'
  );

  const afterSessionB = getData(
    await b.client.auth.getSession(),
    'SESSION_B_RECHECK_FAILED'
  );

  ok(
    sessionA.session.access_token ===
      afterSessionA?.session?.access_token &&
    sessionB.session.access_token ===
      afterSessionB?.session?.access_token,
    'SESSION_CHANGED_DURING_SUSPENSION'
  );

  pass('RC2_EXISTING_SESSION_SEND_DENIED');

  ok(await messageCount() === 1,
    'SUSPENSION_UNAUTHORIZED_INSERT');

  pass('RC2_SUSPENSION_NO_UNAUTHORIZED_INSERT');

  phase = 'SUSPENSION_HISTORY_OBSERVATION';

  const suspendedHistoryA = await history(a);
  const suspendedHistoryB = await history(b);

  ok(Array.isArray(suspendedHistoryA) &&
     Array.isArray(suspendedHistoryB),
     'SUSPENSION_HISTORY_INVALID_RESPONSE');

  process.stdout.write(
    `OBS RC2_SUSPENSION_HISTORY_A=${suspendedHistoryA.length === 0 ? 'DENIED' : 'VISIBLE'}\n`
  );

  process.stdout.write(
    `OBS RC2_SUSPENSION_HISTORY_B=${suspendedHistoryB.length === 0 ? 'DENIED' : 'VISIBLE'}\n`
  );

  const suspensionA = events.aUpdate;
  const suspensionB = events.bUpdate;

  await updateSyntheticMessage(false);

  await delay(3000);

  process.stdout.write(
    `OBS RC2_SUSPENSION_REALTIME_A=${events.aUpdate === suspensionA ? 'NOT_OBSERVED' : 'RECEIVED'}\n`
  );

  process.stdout.write(
    `OBS RC2_SUSPENSION_REALTIME_B=${events.bUpdate === suspensionB ? 'NOT_OBSERVED' : 'RECEIVED'}\n`
  );

  phase = 'ACCOUNT_REACTIVATION';

  await setAccountStatus(b, 'attivo');

  ok(await canOpen(a,b) === true &&
     await canOpen(b,a) === true,
     'REACTIVATION_FAILED');

  pass('RC2_REACTIVATION');

  // Prove that both subscriptions remain operational.
  const restoredA = events.aUpdate;
  const restoredB = events.bUpdate;

  await updateSyntheticMessage(true);

  await until(
    () => events.aUpdate > restoredA &&
          events.bUpdate > restoredB,
    'REACTIVATED_REALTIME_NOT_OPERATIONAL'
  );

  await delay(1200);

  pass('RC2_PRE_CLOSURE_REALTIME_LIVE');

  phase = 'TERMINAL_CLOSURE';

  const closed = await rpc(a, 'close_match_gate21e', {
    target_user_id: b.id,
  });

  ok(closed === true, 'TERMINAL_CLOSURE_RPC_FAILED');

  pass('RC2_TERMINAL_CLOSURE_RPC');

  ok(await closureStatus(a,b) === true,
    'CLOSURE_STATUS_A_FAILED');

  ok(await closureStatus(b,a) === true,
    'CLOSURE_STATUS_B_FAILED');

  pass('RC2_TERMINAL_CLOSURE_STATUS');

  ok(await canOpen(a,b) === false &&
     await canOpen(b,a) === false,
     'CLOSED_CHAT_OPEN_ALLOWED');

  ok(await send(a,b) === false &&
     await send(b,a) === false,
     'CLOSED_CHAT_SEND_ALLOWED');

  pass('RC2_CLOSED_CHAT_SEND_DENIED');

  const closedHistoryA = await history(a);
  const closedHistoryB = await history(b);

  ok(closedHistoryA?.length === 0 &&
     closedHistoryB?.length === 0,
     'CLOSED_CHAT_HISTORY_VISIBLE');

  pass('RC2_CLOSED_HISTORY_DENIED');

  phase = 'REALTIME_AFTER_TERMINAL_CLOSURE';

  const closedUpdatesA = events.aUpdate;
  const closedUpdatesB = events.bUpdate;

  await updateSyntheticMessage(false);

  await delay(3000);

  ok(events.aUpdate === closedUpdatesA &&
     events.bUpdate === closedUpdatesB,
     'CLOSED_CHAT_REALTIME_EVENT_LEAK');

  ok(events.outsider === 0,
    'OUTSIDER_REALTIME_EVENT_LEAK');

  pass('RC2_TERMINAL_REALTIME_DENIED');

  phase = 'FINAL_INTEGRITY';

  ok(await messageCount() === 1,
    'FINAL_MESSAGE_COUNT_INVALID');

  const closures = getData(
    await admin.from('relationship_controls')
      .select('user_a,user_b,closed_by')
      .in('user_a', [a.id,b.id])
      .in('user_b', [a.id,b.id]),
    'CLOSURE_INTEGRITY_QUERY_FAILED'
  );

  ok(
    closures?.length === 1 &&
    closures[0].closed_by === a.id &&
    closures[0].user_a !== closures[0].user_b &&
    [a.id,b.id].includes(closures[0].user_a) &&
    [a.id,b.id].includes(closures[0].user_b),
    'CLOSURE_INTEGRITY_FAILED'
  );

  pass('RC2_FINAL_DATA_INTEGRITY');
}
async function cleanup() {
  let failed = false;
  for (const { client, channel } of activeChannels) {
    try {
      const removed = await Promise.race([
        client.removeChannel(channel),
        delay(2500).then(() => 'timeout'),
      ]);
      if (removed !== 'ok') failed = true;
    } catch { failed = true; }
  }
  for (const client of actors) {
    try { client.realtime.disconnect(); } catch { failed = true; }
  }

  if (!createdIds.length) {
    if (failed) throw new Error('CHANNEL_CLEANUP_FAILED');
    return;
  }
  const ids = [...new Set(createdIds)];
  const operations = [
    admin.from('relationship_controls').delete()
      .in('user_a', ids).in('user_b', ids),
    admin.from('messaggi').delete().in('mittente_id', ids),
    admin.from('messaggi').delete().in('destinatario_id', ids),
    admin.from('likes').delete().in('user_id', ids),
    admin.from('likes').delete().in('user_to', ids),
    admin.from('match_scores').delete().in('user_a', ids),
    admin.from('match_scores').delete().in('user_b', ids),
    admin.from('stanze_360').delete().in('user_id', ids),
  ];
  for (const query of operations) {
    try {
      const result = await query;
      if (result.error) failed = true;
    } catch { failed = true; }
  }
  for (const id of ids) {
    try {
      const result = await admin.auth.admin.deleteUser(id);
      if (result.error) failed = true;
    } catch { failed = true; }
  }
  if (failed) throw new Error('LOCAL_CLEANUP_FAILED');
}

try {
  await run();
  pass('RC2_TARGETED_SECURITY_E2E');
} catch (error) {
  const safeCode = typeof error?.message === 'string' &&
    /^[A-Z0-9_]{1,80}$/.test(error.message) ? error.message : 'UNEXPECTED';
  process.stderr.write(`FAIL RC2_SECURITY_STAGE=${phase}\n`);
  process.stderr.write(`RC2_SECURITY_ERROR_CODE=${safeCode}\n`);
  process.exitCode = 1;
} finally {
  try { await cleanup(); pass('RC2_SECURITY_CLEANUP'); }
  catch { process.stderr.write('FAIL RC2_SECURITY_CLEANUP\n'); process.exitCode = 1; }
}
