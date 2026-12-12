import { useSyncExternalStore } from 'react';
import NetInfo from '@react-native-community/netinfo';

const listeners = new Set();
let disconnect;
let online = true;
function subscribe(listener) {
  listeners.add(listener);
  if (listeners.size === 1) {
    disconnect = NetInfo.addEventListener(network => {
      online =
        network.isConnected !== false && network.isInternetReachable !== false;
      listeners.forEach(notify => notify());
    });
  }
  return () => {
    listeners.delete(listener);
    if (!listeners.size) disconnect();
  };
}
const snapshot = () => online;
export default function useOnline() {
  return useSyncExternalStore(subscribe, snapshot);
}
