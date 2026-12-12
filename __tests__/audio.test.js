import Sound from 'react-native-sound';
import {
  playAudioTrack,
  stopAudioTrack,
  subscribeAudioState,
} from '../src/services/audioService';

jest.mock('react-native-sound', () => {
  const MockSound = jest.fn(function (url, base, ready) {
    Object.assign(this, {
      ready,
      stop: jest.fn(),
      release: jest.fn(),
      play: jest.fn(),
      pause: jest.fn(),
      setCurrentTime: jest.fn(),
      getDuration: () => 60,
      getCurrentTime: cb => cb(3),
    });
  });
  MockSound.setCategory = jest.fn();
  return MockSound;
});
beforeEach(() => {
  jest.useFakeTimers();
  Sound.mockClear();
});
afterEach(() => {
  stopAudioTrack();
  jest.useRealTimers();
});
test('leaving while loading releases the late instance without playback', () => {
  playAudioTrack({ url: 'one' });
  const [one] = Sound.mock.instances;
  stopAudioTrack();
  one.ready();
  expect(one.release).toHaveBeenCalledTimes(1);
  expect(one.play).not.toHaveBeenCalled();
});
test('a stale load error does not stop a newer track', () => {
  playAudioTrack({ url: 'one' });
  playAudioTrack({ url: 'two' });
  const [one, two] = Sound.mock.instances;
  two.ready();
  one.ready(new Error('late'));
  expect(two.play).toHaveBeenCalledTimes(1);
  expect(two.stop).not.toHaveBeenCalled();
});
test('only the active segment receives progress and stale completions are ignored', () => {
  const active = jest.fn(),
    inactive = jest.fn();
  const off1 = subscribeAudioState('one', 2, 8, active);
  const off2 = subscribeAudioState('one', 10, 18, inactive);
  playAudioTrack({ url: 'one', start: 2, end: 8 });
  const [one] = Sound.mock.instances;
  one.ready();
  jest.advanceTimersByTime(400);
  expect(active).toHaveBeenLastCalledWith(
    expect.objectContaining({ currentTime: 3 }),
  );
  expect(inactive).toHaveBeenCalledTimes(1);
  playAudioTrack({ url: 'one', start: 10, end: 18 });
  one.play.mock.calls[0][0](true);
  expect(inactive).toHaveBeenLastCalledWith(
    expect.objectContaining({ isPlaying: true, currentTime: 10 }),
  );
  off1();
  off2();
});

test('only the last segment selected during loading starts playing', () => {
  playAudioTrack({ url: 'one', start: 1, end: 4 });
  playAudioTrack({ url: 'one', start: 12, end: 20 });
  const [one] = Sound.mock.instances;
  one.ready();
  expect(Sound).toHaveBeenCalledTimes(1);
  expect(one.setCurrentTime).toHaveBeenCalledWith(12);
  expect(one.play).toHaveBeenCalledTimes(1);
});

test('a delayed progress callback cannot stop the replacement track', () => {
  playAudioTrack({ url: 'one', start: 1, end: 4 });
  const [one] = Sound.mock.instances;
  one.ready();
  let report;
  one.getCurrentTime = cb => {
    report = cb;
  };
  jest.advanceTimersByTime(200);
  playAudioTrack({ url: 'two', start: 2, end: 5 });
  const two = Sound.mock.instances[1];
  two.ready();
  report(10);
  expect(two.stop).not.toHaveBeenCalled();
});
