import { useCallback, useRef, useState } from 'react';
import { Animated } from 'react-native';

export default function useScrollToTop() {
  const listRef = useRef(null);
  const [visible, setVisible] = useState(false);
  const progress = useRef(new Animated.Value(0)).current;
  const handleScroll = useCallback(
    event => {
      const show = event.nativeEvent.contentOffset.y > 250;
      if (show === visible) return;
      setVisible(show);
      Animated.timing(progress, {
        toValue: show ? 1 : 0,
        duration: 250,
        useNativeDriver: true,
      }).start();
    },
    [visible, progress],
  );
  const scrollToTop = useCallback(() => {
    listRef.current?.scrollToOffset({ offset: 0, animated: true });
  }, []);
  const animation = {
    opacity: progress,
    transform: [
      {
        translateY: progress.interpolate({
          inputRange: [0, 1],
          outputRange: [20, 0],
        }),
      },
    ],
  };
  return { listRef, visible, handleScroll, scrollToTop, animation };
}
