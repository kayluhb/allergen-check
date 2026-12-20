import { useMemo, useRef, useState } from 'react';
import { Image, StyleSheet, Text, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { CropRect } from '../services/labelPhoto';
import { Button } from './Button';
import { colors, space, type } from './theme';

type Props = {
  asset: { uri: string; width: number; height: number };
  onConfirm: (crop: CropRect) => void;
  onCancel: () => void;
};

type NormRect = { left: number; top: number; right: number; bottom: number };
type DragMode = 'tl' | 'tr' | 'bl' | 'br' | 'l' | 'r' | 't' | 'b' | 'move';

const STAGE_PAD_X = 36;
const STAGE_PAD_Y = 24;
const TOUCH_PAD = 28;
const CORNER_HIT = 36;
const EDGE_HIT = 30;
const MIN_BOX_PX = 48;

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

function pickMode(x: number, y: number, rect: NormRect, w: number, h: number): DragMode | null {
  const l = rect.left * w;
  const r = rect.right * w;
  const t = rect.top * h;
  const b = rect.bottom * h;

  const corners: [DragMode, number, number][] = [
    ['tl', l, t],
    ['tr', r, t],
    ['bl', l, b],
    ['br', r, b],
  ];
  let bestCorner: { mode: DragMode; dist: number } | null = null;
  for (const [mode, cx, cy] of corners) {
    const dist = Math.hypot(x - cx, y - cy);
    if (dist <= CORNER_HIT && (!bestCorner || dist < bestCorner.dist)) {
      bestCorner = { mode, dist };
    }
  }
  if (bestCorner) return bestCorner.mode;

  const inY = y >= t - EDGE_HIT && y <= b + EDGE_HIT;
  const inX = x >= l - EDGE_HIT && x <= r + EDGE_HIT;
  const dl = Math.abs(x - l);
  const dr = Math.abs(x - r);
  const dt = Math.abs(y - t);
  const db = Math.abs(y - b);

  const edges: [DragMode, number, boolean][] = [
    ['l', dl, inY],
    ['r', dr, inY],
    ['t', dt, inX],
    ['b', db, inX],
  ];
  let bestEdge: { mode: DragMode; dist: number } | null = null;
  for (const [mode, dist, inRange] of edges) {
    if (inRange && dist <= EDGE_HIT && (!bestEdge || dist < bestEdge.dist)) {
      bestEdge = { mode, dist };
    }
  }
  if (bestEdge) return bestEdge.mode;

  if (x >= l && x <= r && y >= t && y <= b) return 'move';
  return null;
}

export function ImageCropper({ asset, onConfirm, onCancel }: Props) {
  const insets = useSafeAreaInsets();
  const [stageSize, setStageSize] = useState({ width: 0, height: 0 });
  const [rect, setRect] = useState<NormRect>({ left: 0, top: 0, right: 1, bottom: 1 });

  const imgSize = useMemo(() => {
    const availW = Math.max(0, stageSize.width - STAGE_PAD_X * 2);
    const availH = Math.max(0, stageSize.height - STAGE_PAD_Y * 2);
    if (!availW || !availH || !asset.width || !asset.height) return { width: 0, height: 0 };
    const aspect = asset.width / asset.height;
    if (availW / availH > aspect) {
      return { width: Math.round(availH * aspect), height: availH };
    }
    return { width: availW, height: Math.round(availW / aspect) };
  }, [stageSize, asset.width, asset.height]);

  const dragRef = useRef<{ mode: DragMode; start: NormRect; startX: number; startY: number } | null>(null);

  const onResponderGrant = (evt: GestureResponderEvent) => {
    const { width, height } = imgSize;
    if (!width || !height) return;
    const x = evt.nativeEvent.locationX - TOUCH_PAD;
    const y = evt.nativeEvent.locationY - TOUCH_PAD;
    const mode = pickMode(x, y, rect, width, height);
    dragRef.current = mode
      ? { mode, start: rect, startX: evt.nativeEvent.pageX, startY: evt.nativeEvent.pageY }
      : null;
  };

  const onResponderMove = (evt: GestureResponderEvent) => {
    const drag = dragRef.current;
    const { width, height } = imgSize;
    if (!drag || !width || !height) return;
    const dx = (evt.nativeEvent.pageX - drag.startX) / width;
    const dy = (evt.nativeEvent.pageY - drag.startY) / height;
    const minW = Math.min(0.9, MIN_BOX_PX / width);
    const minH = Math.min(0.9, MIN_BOX_PX / height);
    const s = drag.start;

    if (drag.mode === 'move') {
      const bw = s.right - s.left;
      const bh = s.bottom - s.top;
      const left = clamp(s.left + dx, 0, 1 - bw);
      const top = clamp(s.top + dy, 0, 1 - bh);
      setRect({ left, top, right: left + bw, bottom: top + bh });
      return;
    }

    let { left, top, right, bottom } = s;
    if (drag.mode === 'l' || drag.mode === 'tl' || drag.mode === 'bl') {
      left = clamp(s.left + dx, 0, s.right - minW);
    }
    if (drag.mode === 'r' || drag.mode === 'tr' || drag.mode === 'br') {
      right = clamp(s.right + dx, s.left + minW, 1);
    }
    if (drag.mode === 't' || drag.mode === 'tl' || drag.mode === 'tr') {
      top = clamp(s.top + dy, 0, s.bottom - minH);
    }
    if (drag.mode === 'b' || drag.mode === 'bl' || drag.mode === 'br') {
      bottom = clamp(s.bottom + dy, s.top + minH, 1);
    }
    setRect({ left, top, right, bottom });
  };

  const onResponderEnd = () => {
    dragRef.current = null;
  };

  const onStageLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setStageSize({ width, height });
  };

  const confirm = () => {
    const originX = Math.max(0, Math.round(rect.left * asset.width));
    const originY = Math.max(0, Math.round(rect.top * asset.height));
    const width = Math.max(1, Math.min(asset.width - originX, Math.round((rect.right - rect.left) * asset.width)));
    const height = Math.max(1, Math.min(asset.height - originY, Math.round((rect.bottom - rect.top) * asset.height)));
    onConfirm({ originX, originY, width, height });
  };

  const boxLeft = rect.left * imgSize.width;
  const boxTop = rect.top * imgSize.height;
  const boxWidth = (rect.right - rect.left) * imgSize.width;
  const boxHeight = (rect.bottom - rect.top) * imgSize.height;

  return (
    <View style={styles.root}>
      <Text style={styles.hint}>Drag the edges to frame just the ingredient list</Text>

      <View style={styles.stage} onLayout={onStageLayout}>
        {imgSize.width > 0 && imgSize.height > 0 ? (
          <View
            style={{ width: imgSize.width + TOUCH_PAD * 2, height: imgSize.height + TOUCH_PAD * 2, padding: TOUCH_PAD }}
            onStartShouldSetResponder={() => true}
            onMoveShouldSetResponder={() => true}
            onResponderGrant={onResponderGrant}
            onResponderMove={onResponderMove}
            onResponderRelease={onResponderEnd}
            onResponderTerminate={onResponderEnd}
          >
            <View style={{ width: imgSize.width, height: imgSize.height }} pointerEvents="none">
              <Image source={{ uri: asset.uri }} style={styles.image} resizeMode="stretch" />

              {/* Dark scrim outside the crop region */}
              <View style={[styles.scrim, { top: 0, left: 0, right: 0, height: boxTop }]} />
              <View style={[styles.scrim, { top: boxTop + boxHeight, left: 0, right: 0, bottom: 0 }]} />
              <View style={[styles.scrim, { top: boxTop, left: 0, width: boxLeft, height: boxHeight }]} />
              <View style={[styles.scrim, { top: boxTop, left: boxLeft + boxWidth, right: 0, height: boxHeight }]} />

              {/* Crop frame */}
              <View style={[styles.box, { left: boxLeft, top: boxTop, width: boxWidth, height: boxHeight }]}>
                {/* Subtle rule-of-thirds grid */}
                <View style={[styles.gridV, { left: '33.33%' }]} />
                <View style={[styles.gridV, { left: '66.66%' }]} />
                <View style={[styles.gridH, { top: '33.33%' }]} />
                <View style={[styles.gridH, { top: '66.66%' }]} />

                {/* Corner brackets */}
                <View style={[styles.corner, styles.cornerTL]} />
                <View style={[styles.corner, styles.cornerTR]} />
                <View style={[styles.corner, styles.cornerBL]} />
                <View style={[styles.corner, styles.cornerBR]} />

                {/* Edge grab bars */}
                <View style={[styles.edgeBarV, styles.edgeLeft]} />
                <View style={[styles.edgeBarV, styles.edgeRight]} />
                <View style={[styles.edgeBarH, styles.edgeTop]} />
                <View style={[styles.edgeBarH, styles.edgeBottom]} />
              </View>
            </View>
          </View>
        ) : null}
      </View>

      <View style={[styles.footer, { paddingBottom: space.md + insets.bottom }]}>
        <Button title="Use crop" icon="crop" onPress={confirm} />
        <Button title="Cancel" variant="ghost" onPress={onCancel} />
      </View>
    </View>
  );
}

const CORNER_LEN = 22;
const CORNER_THICK = 3.5;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0E1220' },
  hint: { ...type.small, color: 'rgba(255,255,255,0.78)', textAlign: 'center', paddingTop: space.md, paddingHorizontal: space.lg },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  image: { width: '100%', height: '100%' },
  scrim: { position: 'absolute', backgroundColor: 'rgba(0, 0, 0, 0.58)' },
  box: { position: 'absolute', borderWidth: 1.5, borderColor: 'rgba(255, 255, 255, 0.9)' },
  gridV: { position: 'absolute', top: 0, bottom: 0, width: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.35)' },
  gridH: { position: 'absolute', left: 0, right: 0, height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.35)' },
  corner: { position: 'absolute', width: CORNER_LEN, height: CORNER_LEN, borderColor: '#FFFFFF' },
  cornerTL: { top: -2, left: -2, borderTopWidth: CORNER_THICK, borderLeftWidth: CORNER_THICK },
  cornerTR: { top: -2, right: -2, borderTopWidth: CORNER_THICK, borderRightWidth: CORNER_THICK },
  cornerBL: { bottom: -2, left: -2, borderBottomWidth: CORNER_THICK, borderLeftWidth: CORNER_THICK },
  cornerBR: { bottom: -2, right: -2, borderBottomWidth: CORNER_THICK, borderRightWidth: CORNER_THICK },
  edgeBarV: {
    position: 'absolute',
    top: '50%',
    marginTop: -14,
    width: 4,
    height: 28,
    borderRadius: 2,
    backgroundColor: '#FFFFFF',
  },
  edgeLeft: { left: -2.5 },
  edgeRight: { right: -2.5 },
  edgeBarH: {
    position: 'absolute',
    left: '50%',
    marginLeft: -14,
    width: 28,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#FFFFFF',
  },
  edgeTop: { top: -2.5 },
  edgeBottom: { bottom: -2.5 },
  footer: {
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    gap: space.sm,
    backgroundColor: colors.paper,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
});
