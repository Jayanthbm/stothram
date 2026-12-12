import React from 'react';
import { ActivityIndicator } from 'react-native';
import MyText from './MyText';
import NoDataCard from './NoDataCard';

export default function ContentStatus({ state }) {
  if (state.loading)
    return (
      <ActivityIndicator accessibilityLabel="Loading" style={{ margin: 24 }} />
    );
  if (!state.data)
    return (
      <NoDataCard
        title={
          state.offline
            ? 'Offline. No saved content available.'
            : 'Unable to load content.'
        }
        actionLabel="Retry"
        onActionPress={state.retry}
      />
    );
  if (!state.offline && !state.stale) return null;
  return (
    <MyText style={{ textAlign: 'center', paddingVertical: 4 }}>
      {state.offline
        ? 'Offline · Showing saved content'
        : 'Could not refresh · Showing saved content'}
    </MyText>
  );
}
