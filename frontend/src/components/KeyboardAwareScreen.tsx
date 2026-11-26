import React, { ReactNode } from 'react';
import {
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    StyleProp,
    StyleSheet,
    ViewStyle,
} from 'react-native';

type Props = {
    children: ReactNode;
    contentContainerStyle?: StyleProp<ViewStyle>;
    keyboardVerticalOffset?: number;
};

export default function KeyboardAwareScreen({
    children,
    contentContainerStyle,
    keyboardVerticalOffset = 0,
}: Props) {
    return (
        <KeyboardAvoidingView
            style={styles.flex}
            behavior="padding"
            keyboardVerticalOffset={keyboardVerticalOffset}
        >
            <ScrollView
                style={styles.flex}
                contentContainerStyle={[
                    styles.content,
                    contentContainerStyle,
                ]}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode={
                    Platform.OS === 'ios' ? 'interactive' : 'on-drag'
                }
                showsVerticalScrollIndicator={false}
            >
                {children}
            </ScrollView>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    flex: {
        flex: 1,
    },
    content: {
        flexGrow: 1,
        padding: 6,
        paddingBottom: 32,
    },
});