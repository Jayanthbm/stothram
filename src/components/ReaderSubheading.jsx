// src/components/ReaderSubheading.jsx
import React, { memo } from 'react';
import Card from './Card';
import MyText from './MyText';
import { useTheme } from '../contexts/themeContext';

/**
 * ReaderSubheading
 * Renders centered subheadings with appropriate font styles.
 */
const ReaderSubheading = memo(({ title, fontFamily, font, highlight }) => {
  const { theme } = useTheme();
  const isHighlighted = highlight?.lines?.includes(0);
  const isActiveHighlight = isHighlighted && highlight?.activeLine === 0;

  return (
    <Card
      style={{
        backgroundColor: isHighlighted
          ? isActiveHighlight
            ? theme.colors.warningContainer
            : theme.colors.primaryContainer
          : theme.colors.surfaceVariant,
        padding: 2,
        marginVertical: 4,
      }}
      disableRipple={true}
    >
      <MyText
        style={{
          ...(fontFamily && { fontFamily }),
          fontSize: parseInt(font, 10) + 2,
          textAlign: 'center',
          fontWeight: '500',
        }}
      >
        {title
          ?.replace(/\u093a/g, '\u0951')
          .replace(/([\u0c80-\u0cff\u0951\u0952\u1cda]):/g, '$1\u0c83')}
      </MyText>
    </Card>
  );
});

export default ReaderSubheading;
