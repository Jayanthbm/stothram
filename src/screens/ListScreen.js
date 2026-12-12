// src/screens/ListScreen.js
import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
  FlatList,
  LayoutAnimation,
  StyleSheet,
  View,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import MaterialDesignIcons from '@react-native-vector-icons/material-design-icons';
import useScrollToTop from '../utils/useScrollToTop';
import useContent from '../utils/useContent';
import ContentStatus from '../components/ContentStatus';
import AppBar from '../components/AppBar';
import Card from '../components/Card';
import SearchBar from '../components/SearchBar';
import NoDataCard from '../components/NoDataCard';
import { useTheme } from '../contexts/themeContext';
import { SCREEN_NAMES } from '../utils/constants';

import IconList from '../components/IconList';
import ScrolltoTopIcon from '../components/ScrolltoTopIcon';
import MyText from '../components/MyText';
import Chip from '../components/Chip';

import useGridLayout, { GRID_GAP } from '../utils/useGridLayout';

const ListScreen = ({ route }) => {
  const { type } = route.params;
  const { viewType, theme, toggleViewType, showDarkSwitch, toggleTheme } =
    useTheme();
  const navigation = useNavigation();
  const { columns, cardWidth, wide, gridWidth } = useGridLayout();
  const { title, dataUrl } = type;
  const state = useContent(
    title,
    dataUrl,
    SCREEN_NAMES.LIST,
    SCREEN_NAMES.READER,
  );
  const list = state.data?.data;
  const firstVisible = useRef(0);
  const trackVisible = useCallback(({ viewableItems }) => {
    if (viewableItems.length) firstVisible.current = viewableItems[0].index;
  }, []);
  const [searchValue, setSearchValue] = useState('');
  const [rendered, setRendered] = useState(false);
  const { listRef, visible, handleScroll, scrollToTop, animation } =
    useScrollToTop();

  // 🔹 Right icons (theme + toggle view)
  const rightIcons = useMemo(() => {
    const icons = [];
    if (showDarkSwitch) {
      icons.push({ iconName: 'theme-light-dark', onPress: toggleTheme });
    }
    icons.push({
      iconName: viewType === 'list' ? 'view-grid' : 'view-list',
      onPress: () => {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        toggleViewType();
      },
    });
    return icons;
  }, [showDarkSwitch, toggleTheme, viewType, toggleViewType]);

  const searchIndex = useMemo(
    () =>
      (list || []).map(item => ({
        item,
        id: String(item.id ?? ''),
        text: [item.title, item.displayTitle].join(' ').toLowerCase(),
      })),
    [list],
  );
  const filteredData = useMemo(() => {
    const query = searchValue.trim().toLowerCase();
    if (!query) return list || [];
    const field = /^\d+$/.test(query) ? 'id' : 'text';
    return searchIndex
      .filter(entry => entry[field].includes(query))
      .map(entry => entry.item);
  }, [list, searchIndex, searchValue]);

  const handleSearch = text => {
    setSearchValue(text);
    setRendered(true);
  };

  const handleItemClick = useCallback(
    item => navigation.navigate('Reader', { item, type: type }),
    [navigation, type],
  );

  const renderItem = useCallback(
    ({ item }) =>
      viewType === 'list' ? (
        <IconList
          id={item.id}
          leftIcon="note-text"
          title={item.displayTitle || item.title}
          onPress={() => handleItemClick(item)}
          textStyle={{
            fontSize: 18,
            fontWeight: '600',
            textOverflow: 'ellipsis',
            fontFamily: 'NotoSerif',
          }}
        />
      ) : (
        <Card
          onPress={() => handleItemClick(item)}
          style={{
            width: cardWidth,
            height: wide ? 160 : 130,
            ...(wide && { marginVertical: 0 }),
          }}
        >
          <View style={styles.cardGridContent}>
            <View style={styles.chipContainer}>
              <Chip label={item.id} />
            </View>
            <MaterialDesignIcons
              name="note-text"
              size={60}
              color={theme.colors.primary}
            />
            <MyText numberOfLines={wide ? 2 : 1} style={styles.gridTitle}>
              {item.displayTitle || item.title}
            </MyText>
          </View>
        </Card>
      ),
    [viewType, handleItemClick, wide, cardWidth, theme.colors.primary],
  );

  // ✅ Handle hardware back only when screen focused
  useFocusEffect(
    useCallback(() => {
      const onBackPress = () => {
        if (navigation.canGoBack()) {
          navigation.goBack();
        } else {
          navigation.navigate(SCREEN_NAMES.HOME);
        }
        return true;
      };
      const sub = BackHandler.addEventListener(
        'hardwareBackPress',
        onBackPress,
      );
      return () => sub.remove();
    }, [navigation]),
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <AppBar title={title} rightIcons={rightIcons} />

      <View
        style={{
          flex: 1,
          alignSelf: 'center',
          width: viewType === 'list' ? Math.min(gridWidth, 820) : gridWidth,
        }}
      >
        <View style={styles.searchWrapper}>
          <SearchBar
            placeholder={`Search ${title}`}
            value={searchValue}
            onChangeText={handleSearch}
            onClear={() => setSearchValue('')}
          />
        </View>

        <ContentStatus state={state} />
        {state.data && rendered && filteredData.length === 0 && (
          <NoDataCard
            title={`No data found in ${title}`}
            onActionPress={() => {
              setSearchValue('');
              handleSearch('');
            }}
          />
        )}

        <FlatList
          ref={listRef}
          onViewableItemsChanged={trackVisible}
          initialScrollIndex={
            viewType !== 'list' && filteredData.length
              ? Math.floor(
                  Math.min(firstVisible.current, filteredData.length - 1) /
                    columns,
                )
              : undefined
          }
          getItemLayout={
            viewType === 'list'
              ? undefined
              : (_, index) => {
                  const length = (wide ? 160 : 130 + 16) + GRID_GAP;
                  return { index, length, offset: index * length };
                }
          }
          data={filteredData}
          keyExtractor={(item, index) => `${item.id ?? item.title}-${index}`}
          numColumns={viewType === 'list' ? 1 : columns}
          renderItem={renderItem}
          columnWrapperStyle={viewType === 'list' ? null : styles.gridRow}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          key={viewType === 'list' ? 'list' : columns}
          removeClippedSubviews={false}
          initialNumToRender={10}
          windowSize={5}
          onScroll={handleScroll}
          scrollEventThrottle={16}
        />

        {/* 🧭 Scroll to Top Button with Fade + Slide */}
        <Animated.View
          pointerEvents={visible ? 'box-none' : 'none'}
          style={animation}
        >
          <ScrolltoTopIcon
            visible={visible}
            onPress={scrollToTop}
            align={viewType === 'list' ? 'right' : 'center'}
          />
        </Animated.View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  listContent: {
    paddingHorizontal: GRID_GAP,
    paddingBottom: GRID_GAP * 2,
  },
  gridRow: {
    columnGap: GRID_GAP,
    marginBottom: GRID_GAP,
  },
  cardGridContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipContainer: {
    position: 'absolute',
    top: 1,
    left: 1,
  },
  gridTitle: {
    textAlign: 'center',
    marginTop: 6,
    fontSize: 16,
    fontWeight: '700',
    textOverflow: 'ellipsis',
    fontFamily: 'NotoSerif',
  },
  searchWrapper: {
    marginHorizontal: 10,
    marginVertical: 10,
  },
});

export default ListScreen;
