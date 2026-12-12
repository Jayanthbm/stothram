// src/components/BottomSheetModal.jsx

import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Modal,
  ScrollView,
  TouchableWithoutFeedback,
  View,
  Platform,
  StyleSheet,
} from 'react-native';
import { useTheme } from '../contexts/themeContext';
import PageTitle from './PageTitle';

const BottomSheetModal = ({ visible = false, closeModal, title, children }) => {
  const { theme } = useTheme();

  const [height, setHeight] = useState(0);
  const progress = useRef(new Animated.Value(1)).current;
  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, height],
  });
  const overlayOpacity = useRef(new Animated.Value(0)).current;

  // Animate open/close
  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.timing(progress, {
          toValue: 0,
          duration: 280,
          useNativeDriver: true,
        }),
        Animated.timing(overlayOpacity, {
          toValue: 1,
          duration: 250,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(progress, {
          toValue: 1,
          duration: 240,
          useNativeDriver: true,
        }),
        Animated.timing(overlayOpacity, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [visible, progress, overlayOpacity]);

  return (
    <Modal
      visible={visible}
      supportedOrientations={['portrait', 'portrait-upside-down', 'landscape']}
      transparent
      animationType="none"
      onRequestClose={closeModal}
      statusBarTranslucent
    >
      {/* ✅ Fix: use translucent overlay color */}
      <TouchableWithoutFeedback onPress={closeModal}>
        <Animated.View
          style={[
            styles.overlay,
            {
              backgroundColor: 'rgba(0,0,0,0.4)', // ← Fixed: consistent dimming
              opacity: overlayOpacity,
            },
          ]}
        />
      </TouchableWithoutFeedback>

      <Animated.View
        onLayout={event => setHeight(event.nativeEvent.layout.height)}
        style={[
          styles.sheet,
          !height && { opacity: 0 },
          {
            backgroundColor: theme.colors.surface,
            shadowColor: theme.colors.shadow,
            transform: [{ translateY }],
          },
        ]}
      >
        {/* Handle bar */}
        <View
          style={[
            styles.handle,
            { backgroundColor: theme.colors.outlineVariant || '#999' },
          ]}
        />

        {title ? <PageTitle title={title} /> : null}

        <ScrollView style={styles.content} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      </Animated.View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
  },
  sheet: {
    position: 'absolute',
    bottom: 0,
    width: '100%',
    maxWidth: 560,
    maxHeight: '90%',
    alignSelf: 'center',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 20 + (Platform.OS === 'android' ? 16 : 0),
    elevation: 8,
    shadowOpacity: 0.25,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: -4 },
  },
  handle: {
    width: 50,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 12,
    opacity: 0.4,
  },
  content: {
    marginTop: 4,
  },
});

export default BottomSheetModal;
