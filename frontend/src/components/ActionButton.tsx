// frontend/src/components/ActionButton.tsx
import React from 'react';
import { StyleSheet, Text, Pressable, ActivityIndicator, ViewStyle, TextStyle } from 'react-native';
import { colors } from '../theme/colors';

interface ActionButtonProps {
    title: string;
    onPress: () => void;
    variant?: 'primary' | 'secondary' | 'danger' | 'outline';
    size?: 'sm' | 'md' | 'lg';
    loading?: boolean;
    disabled?: boolean;
    style?: ViewStyle;
    textStyle?: TextStyle;
}

export const ActionButton: React.FC<ActionButtonProps> = ({
    title,
    onPress,
    variant = 'primary',
    size = 'md',
    loading = false,
    disabled = false,
    style,
    textStyle,
}) => {
    const isInteractive = !loading && !disabled;

    return (
        <Pressable
            onPress={isInteractive ? onPress : undefined}
            android_ripple={{ color: 'rgba(0,0,0,0.1)' }}
            style={({ pressed }) => [
                styles.base,
                styles[variant],
                styles[`size_${size}`],
                pressed && isInteractive && styles.pressed,
                disabled && styles.disabled,
                style,
            ]}
        >
            {loading ? (
                <ActivityIndicator
                    size="small"
                    color={variant === 'outline' || variant === 'secondary' ? colors.primary : colors.textInverse}
                />
            ) : (
                <Text
                    style={[
                        styles.textBase,
                        styles[`text_${variant}`],
                        styles[`textSize_${size}`],
                        disabled && styles.textDisabled,
                        textStyle,
                    ]}
                >
                    {title}
                </Text>
            )}
        </Pressable>
    );
};

const styles = StyleSheet.create({
    base: {
        borderRadius: 8,
        alignItems: 'center',
        justifyContent: 'center',
        flexDirection: 'row',
    },
    pressed: {
        opacity: 0.82,
        transform: [{ scale: 0.99 }],
    },
    disabled: {
        opacity: 0.5,
    },
    primary: {
        backgroundColor: colors.primary,
    },
    secondary: {
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
    },
    danger: {
        backgroundColor: colors.danger,
    },
    outline: {
        backgroundColor: 'transparent',
        borderWidth: 1,
        borderColor: colors.primary,
    },
    size_sm: {
        paddingHorizontal: 10,
        paddingVertical: 6,
    },
    size_md: {
        paddingHorizontal: 16,
        paddingVertical: 10,
    },
    size_lg: {
        paddingHorizontal: 20,
        paddingVertical: 14,
    },
    textBase: {
        fontWeight: '600',
    },
    text_primary: {
        color: colors.textInverse,
    },
    text_secondary: {
        color: colors.textPrimary,
    },
    text_danger: {
        color: colors.textInverse,
    },
    text_outline: {
        color: colors.primary,
    },
    textSize_sm: {
        fontSize: 12,
    },
    textSize_md: {
        fontSize: 14,
    },
    textSize_lg: {
        fontSize: 16,
    },
    textDisabled: {
        color: colors.textMuted,
    },
});
