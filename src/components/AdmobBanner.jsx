// src/components/AdmobBanner.jsx

import React, { useRef } from 'react';
import { View, StyleSheet } from 'react-native';
import {
  BannerAd,
  BannerAdSize,
  TestIds,
} from 'react-native-google-mobile-ads';
import { AD_UNITS_BANNER } from '../utils/constants';
import { useTheme } from '../contexts/themeContext';

const BANNER_HEIGHT = 50;

const pickBannerUnitId = () => {
  if (__DEV__ || AD_UNITS_BANNER.length === 0) {
    return TestIds.BANNER;
  }
  return AD_UNITS_BANNER[Math.floor(Math.random() * AD_UNITS_BANNER.length)];
};

const AdmobBanner = () => {
  const { theme } = useTheme();
  // Keep one unit id for the life of the component, so the ad does not reload
  // on every render.
  const unitId = useRef(pickBannerUnitId()).current;

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: theme.colors.background },
      ]}
    >
      <BannerAd unitId={unitId} size={BannerAdSize.BANNER} />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    height: BANNER_HEIGHT,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default AdmobBanner;
