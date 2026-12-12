import Sound from 'react-native-sound';

Sound.setCategory('Playback');

let sound = null;
let timer = null;
let playback = 0;
let loading = false;
const idle = {
  currentUrl: null,
  isPlaying: false,
  currentTime: 0,
  duration: 0,
  activeStartTimestamp: 0,
  activeEndTimestamp: 0,
};
let state = idle;
const listeners = new Set();

function matches(track, { url, start, end }) {
  return (
    track.currentUrl === url &&
    track.activeStartTimestamp === start &&
    track.activeEndTimestamp === end
  );
}

function publish(next) {
  const previous = state;
  state = next;
  for (const listener of listeners) {
    if (matches(next, listener)) listener.callback(next);
    else if (matches(previous, listener)) listener.callback(idle);
  }
}

export function subscribeAudioState(url, start, end, callback) {
  const listener = { url, start, end, callback };
  listeners.add(listener);
  callback(matches(state, listener) ? state : idle);
  return () => listeners.delete(listener);
}

function invalidatePlayback() {
  playback++;
  clearInterval(timer);
  timer = null;
}

function play() {
  invalidatePlayback();
  const token = playback;
  publish({ ...state, isPlaying: true });
  const instance = sound;
  timer = setInterval(() => {
    if (token !== playback) return;
    instance.getCurrentTime(seconds => {
      if (token !== playback) return;
      if (state.activeEndTimestamp > 0 && seconds >= state.activeEndTimestamp) {
        stopAudioTrack();
      } else {
        publish({ ...state, currentTime: seconds });
      }
    });
  }, 200);
  instance.play(success => {
    if (token !== playback) return;
    if (!success) return stopAudioTrack();
    invalidatePlayback();
    publish({
      ...state,
      isPlaying: false,
      currentTime: state.activeStartTimestamp,
    });
  });
}

export function stopAudioTrack() {
  invalidatePlayback();
  const previous = sound;
  sound = null;
  // react-native-sound can only release a prepared instance. A pending
  // instance releases itself in its load callback once preparation ends.
  if (previous && !loading) {
    try {
      previous.stop();
    } catch (error) {
      console.warn('Audio stop failed', error);
    }
    try {
      previous.release();
    } catch (error) {
      console.warn('Audio release failed', error);
    }
  }
  loading = false;
  publish(idle);
}

export function playAudioTrack({ url, start = 0, end = 0 }) {
  if (!url) return;
  const segment = {
    currentUrl: url,
    activeStartTimestamp: start,
    activeEndTimestamp: end,
    currentTime: start,
  };
  if (sound && state.currentUrl === url) {
    if (loading) {
      publish({ ...state, ...segment });
      return;
    }
    if (!matches(state, { url, start, end })) {
      invalidatePlayback();
      sound.setCurrentTime(start);
      publish({ ...state, ...segment });
    } else if (state.isPlaying) {
      invalidatePlayback();
      sound.pause();
      publish({ ...state, isPlaying: false });
      return;
    } else if (state.currentTime === start) {
      sound.setCurrentTime(start);
    }
    play();
    return;
  }
  stopAudioTrack();
  loading = true;
  publish({ ...idle, ...segment });
  const instance = new Sound(url, '', error => {
    if (instance !== sound) {
      if (!error) instance.release();
      return;
    }
    if (error) {
      console.warn('Audio load failed', error);
      stopAudioTrack();
      return;
    }
    loading = false;
    publish({ ...state, duration: instance.getDuration() });
    if (state.currentTime > 0) instance.setCurrentTime(state.currentTime);
    play();
  });
  sound = instance;
}

export function seekAudioTrack(seconds) {
  if (!sound) return;
  if (!loading) sound.setCurrentTime(seconds);
  publish({ ...state, currentTime: seconds });
}
