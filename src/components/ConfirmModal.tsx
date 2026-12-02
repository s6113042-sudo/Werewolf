import React from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Colors } from '../theme/colors';

interface ConfirmModalProps {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  confirmTone?: 'primary' | 'danger';
  secondaryLabel?: string;
  onConfirm: () => void;
  onSecondary?: () => void;
  onCancel: () => void;
}

export default function ConfirmModal({
  visible,
  title,
  message,
  confirmLabel,
  confirmTone = 'primary',
  secondaryLabel,
  onConfirm,
  onSecondary,
  onCancel,
}: ConfirmModalProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <View style={styles.panel}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.message}>{message}</Text>
          <TouchableOpacity
            style={[styles.button, confirmTone === 'danger' ? styles.dangerButton : styles.primaryButton]}
            onPress={onConfirm}
            activeOpacity={0.82}
          >
            <Text style={styles.primaryText}>{confirmLabel}</Text>
          </TouchableOpacity>
          {secondaryLabel && onSecondary && (
            <TouchableOpacity style={styles.button} onPress={onSecondary} activeOpacity={0.82}>
              <Text style={styles.secondaryText}>{secondaryLabel}</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity style={styles.cancelButton} onPress={onCancel} activeOpacity={0.82}>
            <Text style={styles.cancelText}>取消</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: '#00000099',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  panel: {
    width: '100%',
    backgroundColor: Colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.surfaceLight,
    padding: 18,
    gap: 10,
  },
  title: { color: Colors.text, fontSize: 18, fontWeight: 'bold' },
  message: { color: Colors.textDim, fontSize: 14, lineHeight: 21 },
  button: {
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: Colors.surfaceLight,
  },
  primaryButton: { backgroundColor: Colors.primary },
  dangerButton: { backgroundColor: Colors.danger },
  primaryText: { color: Colors.text, fontSize: 15, fontWeight: 'bold' },
  secondaryText: { color: Colors.text, fontSize: 15, fontWeight: 'bold' },
  cancelButton: { alignItems: 'center', paddingVertical: 8 },
  cancelText: { color: Colors.textDim, fontSize: 14 },
});
