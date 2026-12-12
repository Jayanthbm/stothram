// src/screens/ReaderScreen.js
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Animated,
  BackHandler,
  FlatList,
  LayoutAnimation,
  StyleSheet,
  View,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import useScrollToTop from '../utils/useScrollToTop';
import useContent from '../utils/useContent';
import ContentStatus from '../components/ContentStatus';
import AppBar from '../components/AppBar';
import BottomSheetModal from '../components/BottomSheetModal';
import IconList from '../components/IconList';
import MaterialDesignIcons from '@react-native-vector-icons/material-design-icons';
import NoDataCard from '../components/NoDataCard';
import MaterialSlider from '../components/MaterialSlider';
import ScrolltoTopIcon from '../components/ScrolltoTopIcon';
import ReaderParagraph from '../components/ReaderParagraph';
import ReaderSubheading from '../components/ReaderSubheading';
import ReaderAudioButton from '../components/ReaderAudioButton';

import {
  getAvailableLanguages,
  getAvailableMeaningLanguages,
  getFontForLanguage,
} from '../utils/readerUtils';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { stopAudioTrack } from '../services/audioService';
import { CACHED_DATA_KEYS, SCREEN_NAMES } from '../utils/constants';

import { useTheme, useReaderFont } from '../contexts/themeContext';

const LANGUAGE_MAPPER = { kn: 'Kannada', en: 'English' };

const ReaderScreen = ({ route }) => {
  const { item, type } = route.params;
  const navigation = useNavigation();
  const { theme, toggleTheme, showDarkSwitch } = useTheme();

  const { font, previewFont, updateFont } = useReaderFont();
  const state = useContent(item.title, item.dataUrl, SCREEN_NAMES.READER);
  const readerData = state.data;
  const displayTitle = readerData?.title || item.displayTitle || item.title;
  const languages = useMemo(
    () => getAvailableLanguages(readerData?.supportedLanguages),
    [readerData],
  );
  const [selectedLanguage, setCurrentLanguage] = useState(null);
  const currentLanguage = languages.includes(selectedLanguage)
    ? selectedLanguage
    : readerData?.defaultLanguage || 'kn';
  const [showLanguageModal, setShowLanguageModal] = useState(false);
  const { listRef, visible, handleScroll, scrollToTop, animation } =
    useScrollToTop();

  const [showMeanings, setShowMeanings] = useState(false);
  const [meaningLanguage, setMeaningLanguage] = useState(null);
  const [showMeaningLanguageModal, setShowMeaningLanguageModal] =
    useState(false);

  // Load saved meaning language on mount
  useEffect(() => {
    const loadSavedMeaningLang = async () => {
      try {
        const savedLang = await AsyncStorage.getItem(
          CACHED_DATA_KEYS.MEANING_LANGUAGE,
        );
        if (savedLang) {
          setMeaningLanguage(savedLang);
        }
      } catch (err) {
        console.error('Error loading saved meaning language:', err);
      }
    };
    loadSavedMeaningLang();
  }, []);

  const handleSelectMeaningLanguage = async lang => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setMeaningLanguage(lang);
    setShowMeaningLanguageModal(false);
    try {
      await AsyncStorage.setItem(CACHED_DATA_KEYS.MEANING_LANGUAGE, lang);
    } catch (err) {
      console.error('Error saving meaning language:', err);
    }
  };

  const meaningLanguages = useMemo(
    () => getAvailableMeaningLanguages(readerData),
    [readerData],
  );

  const hasMeanings = meaningLanguages.length > 0;

  // 🔹 Right AppBar icons (max 3 icons; hide theme toggle if Meaning, Meaning Language, and Translate are all present)
  const rightIcons = useMemo(() => {
    const icons = [];
    const hasMeaningLangIcon = hasMeanings && meaningLanguages.length > 1;
    const hasTranslateIcon = languages && languages.length > 1;

    // Hide dark/light switch if all 3 feature icons (Meaning, Meaning Lang, Translate) are present
    const hideThemeForThreeIcons =
      hasMeanings && hasMeaningLangIcon && hasTranslateIcon;

    if (showDarkSwitch && !hideThemeForThreeIcons) {
      icons.push({ iconName: 'theme-light-dark', onPress: toggleTheme });
    }

    if (hasMeanings) {
      icons.push({
        iconName: showMeanings ? 'book-open-variant' : 'book-outline',
        onPress: () => {
          LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
          setShowMeanings(prev => !prev);
        },
      });
      if (hasMeaningLangIcon) {
        icons.push({
          iconName: 'subtitles-outline',
          onPress: () => setShowMeaningLanguageModal(true),
        });
      }
    }

    if (hasTranslateIcon) {
      icons.push({
        iconName: 'translate',
        onPress: () => setShowLanguageModal(true),
      });
    }

    // Ensure maximum 3 icons strictly
    return icons.slice(0, 3);
  }, [
    showDarkSwitch,
    toggleTheme,
    hasMeanings,
    showMeanings,
    meaningLanguages,
    languages,
  ]);

  // ✅ Handle hardware back press cleanly & stop audio when leaving reader screen
  useFocusEffect(
    useCallback(() => {
      const onBackPress = () => {
        stopAudioTrack();
        if (navigation.canGoBack()) navigation.goBack();
        else navigation.navigate(SCREEN_NAMES.LIST, { type });
        return true;
      };
      const sub = BackHandler.addEventListener(
        'hardwareBackPress',
        onBackPress,
      );
      return () => {
        sub.remove();
        stopAudioTrack();
      };
    }, [navigation, type]),
  );

  // 🔹 Render item callback using modular components
  const renderItem = useCallback(
    ({ item: contentItem }) => {
      const contentType = contentItem.type || 'paragraph';
      const fontFamily = getFontForLanguage(
        readerData?.fonts,
        currentLanguage,
        contentType,
      );

      if (contentType === 'paragraph') {
        return (
          <ReaderParagraph
            item={contentItem}
            globalAudio={readerData?.audio}
            fontFamily={fontFamily}
            font={font}
            currentLanguage={currentLanguage}
            showMeanings={showMeanings}
            meaningLanguage={meaningLanguage}
          />
        );
      }

      if (contentType === 'subheading') {
        return (
          <ReaderSubheading
            title={contentItem.title}
            fontFamily={fontFamily}
            font={font}
          />
        );
      }

      return null;
    },
    [
      readerData?.fonts,
      readerData?.audio,
      currentLanguage,
      font,
      showMeanings,
      meaningLanguage,
    ],
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <AppBar title={displayTitle} rightIcons={rightIcons} />

      <View style={styles.readingColumn}>
        <ReaderAudioButton
          audioUrl={readerData?.audio?.url}
          isTopPlayer={true}
          title={item?.title}
          displayTitle={displayTitle}
        />

        <MaterialSlider
          value={font}
          onValueChange={previewFont}
          onCommit={updateFont}
          min={15}
          max={30}
          step={1}
        />

        <ContentStatus state={state} />
        <FlatList
          ref={listRef}
          data={readerData?.content}
          keyExtractor={(_item, index) => index.toString()}
          renderItem={renderItem}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 60 }}
          showsVerticalScrollIndicator={false}
          removeClippedSubviews
          initialNumToRender={10}
          windowSize={5}
          onScroll={handleScroll}
          scrollEventThrottle={16}
          maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
          key={item.dataUrl}
          ListEmptyComponent={
            readerData ? <NoDataCard title="No content available" /> : null
          }
        />

        {/* 🌟 Floating Scroll to Top Button */}
        <Animated.View
          pointerEvents={visible ? 'box-none' : 'none'}
          style={animation}
        >
          <ScrolltoTopIcon
            visible={visible}
            onPress={scrollToTop}
            align="right"
          />
        </Animated.View>
      </View>

      <BottomSheetModal
        title={'Choose Language'}
        visible={showLanguageModal}
        closeModal={() => setShowLanguageModal(false)}
      >
        {languages?.map(language => (
          <IconList
            key={language}
            title={LANGUAGE_MAPPER[language] || language.toUpperCase()}
            leftIcon="translate-variant"
            subtitle={`Change language to ${
              LANGUAGE_MAPPER[language] || language
            }`}
            onPress={() => {
              LayoutAnimation.configureNext(
                LayoutAnimation.Presets.easeInEaseOut,
              );
              setCurrentLanguage(language);
              setShowLanguageModal(false);
            }}
            rightContent={
              currentLanguage === language ? (
                <MaterialDesignIcons
                  name="check-decagram"
                  size={24}
                  color={theme.colors.primary}
                />
              ) : null
            }
          />
        ))}
      </BottomSheetModal>

      {/* 🔹 Meaning Language Selector Modal */}
      <BottomSheetModal
        title={'Choose Meaning Language'}
        visible={showMeaningLanguageModal}
        closeModal={() => setShowMeaningLanguageModal(false)}
      >
        {meaningLanguages?.map(lang => (
          <IconList
            key={lang}
            title={LANGUAGE_MAPPER[lang] || lang.toUpperCase()}
            leftIcon="subtitles-outline"
            subtitle={`Display meanings in ${LANGUAGE_MAPPER[lang] || lang}`}
            onPress={() => handleSelectMeaningLanguage(lang)}
            rightContent={
              (meaningLanguage || currentLanguage) === lang ? (
                <MaterialDesignIcons
                  name="check-decagram"
                  size={24}
                  color={theme.colors.primary}
                />
              ) : null
            }
          />
        ))}
      </BottomSheetModal>
    </View>
  );
};

const styles = StyleSheet.create({
  readingColumn: { flex: 1, width: '100%', maxWidth: 800, alignSelf: 'center' },
});

export default ReaderScreen;
