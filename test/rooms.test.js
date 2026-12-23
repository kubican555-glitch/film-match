import test from 'node:test';
import assert from 'node:assert/strict';
import {
  continueSwiping,
  createRoom,
  joinRoom,
  pickRandomMatch,
  submitSwipe,
  undoSwipe,
} from '../lib/rooms.js';

test('Full couple flow: create, join, swipe, undo, match, complete, random pick', async () => {
  const hostRoom = await createRoom({
    filters: { mediaType: 'movie', minYear: 2000, minRating: 6.0 },
    targetMatches: 2,
  });

  assert.equal(hostRoom.status, 'waiting');
  assert.equal(hostRoom.code.length, 6);
  assert.ok(hostRoom.remainingMovies.length >= 2);

  const guestRoom = await joinRoom(hostRoom.code);
  assert.equal(guestRoom.status, 'swiping');
  assert.equal(guestRoom.partnerJoined, true);

  const firstMovie = hostRoom.remainingMovies[0];
  const secondMovie = hostRoom.remainingMovies[1];

  // Host likes first movie, then undoes, then likes again
  await submitSwipe(hostRoom.code, hostRoom.playerId, firstMovie.id, 'like');
  const afterUndo = await undoSwipe(hostRoom.code, hostRoom.playerId);
  assert.equal(afterUndo.remainingMovies[0].id, firstMovie.id);

  await submitSwipe(hostRoom.code, hostRoom.playerId, firstMovie.id, 'like');
  const afterMatch1 = await submitSwipe(hostRoom.code, guestRoom.playerId, firstMovie.id, 'like');
  assert.equal(afterMatch1.matches.length, 1);
  assert.equal(afterMatch1.newMatch.id, firstMovie.id);
  assert.equal(afterMatch1.status, 'swiping');

  // Second match completes the session (targetMatches = 2)
  await submitSwipe(hostRoom.code, hostRoom.playerId, secondMovie.id, 'like');
  const afterMatch2 = await submitSwipe(hostRoom.code, guestRoom.playerId, secondMovie.id, 'like');
  assert.equal(afterMatch2.matches.length, 2);
  assert.equal(afterMatch2.status, 'completed');

  // Synchronized randomizer picks one of the matched movies
  const afterRandom = await pickRandomMatch(hostRoom.code, hostRoom.playerId);
  assert.ok([firstMovie.id, secondMovie.id].includes(afterRandom.randomPickId));

  // Continue swiping increases target and resumes
  const afterContinue = await continueSwiping(hostRoom.code, hostRoom.playerId);
  assert.equal(afterContinue.status, 'swiping');
  assert.ok(afterContinue.targetMatches > 2);
});

test('Solo mode: starts swiping immediately and completes on target likes', async () => {
  const soloRoom = await createRoom({
    filters: { mediaType: 'movie', minYear: 2000, minRating: 6.0 },
    targetMatches: 2,
    solo: true,
  });

  assert.equal(soloRoom.solo, true);
  assert.equal(soloRoom.status, 'swiping');

  const m1 = soloRoom.remainingMovies[0];
  const m2 = soloRoom.remainingMovies[1];

  const s1 = await submitSwipe(soloRoom.code, soloRoom.playerId, m1.id, 'like');
  assert.equal(s1.matches.length, 1);
  assert.equal(s1.status, 'swiping');

  const s2 = await submitSwipe(soloRoom.code, soloRoom.playerId, m2.id, 'like');
  assert.equal(s2.matches.length, 2);
  assert.equal(s2.status, 'completed');
});
