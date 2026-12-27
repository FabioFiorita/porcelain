import { importedFrom } from './web-rules.mjs';

const controls = new Set([
  'Button',
  'Pressable',
  'TouchableOpacity',
  'TouchableHighlight',
  'TouchableWithoutFeedback',
  'TouchableNativeFeedback',
  'TextInput',
  'Switch',
  'Modal',
  'Platform',
  'Text',
  'StyleSheet',
  'Animated',
]);

const nativeUi = new Set([
  '@expo/ui',
  '@expo/ui/swift-ui',
  '@expo/ui/jetpack-compose',
]);
const sheetNames = new Set(['BottomSheet', 'ModalBottomSheet']);
const sheetMessage =
  'Present sheets as expo-router form-sheet routes built with components/ui/sheet, because a hand-made bottom sheet has no route or link, draws its own dismiss controls and sits around the tab bar instead of above it.';

const tabOwners = [
  '/apps/mobile/src/app/',
  '/apps/mobile/src/shared/rules/tab-href.ts',
  '/apps/mobile/src/shared/rules/tab-switch.ts',
  '/apps/mobile/src/shared/application/open-tab.ts',
];

export const mobileRules = {
  'mobile-tabs-are-peers': {
    create(context) {
      const path = context.filename.replaceAll('\\', '/');
      if (
        !path.includes('/apps/mobile/src/') ||
        /\.spec\.tsx?$/.test(path) ||
        tabOwners.some((owner) => path.includes(owner))
      )
        return {};
      const message =
        'Switch tabs with useOpenTab from shared/application/open-tab, and open a detail inside the current tab with a path that names no tab group, because a link into another tab group stacks a second copy of that tab or leaves the screen you came from, while each tab keeps its own stack.';
      const intoTab = (text) => text.startsWith('/(tabs)');
      return {
        Literal(node) {
          if (typeof node.value === 'string' && intoTab(node.value))
            context.report({ node, message });
        },
        TemplateLiteral(node) {
          if (intoTab(node.quasis[0]?.value.cooked ?? ''))
            context.report({ node, message });
        },
        CallExpression(node) {
          if (
            node.callee.type === 'Identifier' &&
            node.callee.name === 'tabHref'
          )
            context.report({ node, message });
        },
      };
    },
  },
  'mobile-native-ui': {
    create(context) {
      const path = context.filename.replaceAll('\\', '/');
      if (!path.includes('/apps/mobile/src/')) return {};
      const primitive =
        /\/apps\/mobile\/src\/components\/ui\/[a-z-]+(?:\.(?:ios|android))?\.tsx?$/.test(
          path,
        );
      const message =
        'Draw custom content and controls only in components/ui; use Expo UI and expo-router for system chrome and .ios/.android modules for platform differences, because feature views compose primitives instead of duplicating them.';
      const check = (node) => {
        const source = node.source?.value;
        const runtime =
          node.importKind !== 'type' &&
          node.exportKind !== 'type' &&
          ((node.specifiers?.length ?? 0) === 0 ||
            node.specifiers.some(
              (specifier) =>
                specifier.importKind !== 'type' &&
                specifier.exportKind !== 'type',
            ));
        if (
          runtime &&
          source === 'expo' &&
          !primitive &&
          node.specifiers?.some(
            (specifier) =>
              specifier.type === 'ImportNamespaceSpecifier' ||
              (specifier.imported?.name ?? specifier.local?.name) ===
                'requireNativeView',
          )
        )
          context.report({
            node,
            message:
              'Bind custom native renderers only inside components/ui, because features compose the public primitive instead of bypassing its rendering contract.',
          });
        if (
          runtime &&
          source === 'expo-router/native-tabs' &&
          !path.endsWith('/shell/app-tabs.tsx')
        )
          context.report({
            node,
            message:
              'Keep NativeTabs in shell/app-tabs.tsx; phone and tablet share one tab shell, and the system adapts it into the iPad sidebar, so a second tab navigator would split the app into two layouts again.',
          });
        if (runtime && source === '@expo/ui/community/bottom-sheet')
          context.report({ node, message: sheetMessage });
        if (runtime && nativeUi.has(source))
          for (const specifier of node.specifiers ?? []) {
            if (
              specifier.type !== 'ImportSpecifier' ||
              specifier.importKind === 'type' ||
              specifier.exportKind === 'type'
            )
              continue;
            const name = specifier.imported?.name ?? specifier.local?.name;
            if (sheetNames.has(name))
              context.report({ node: specifier, message: sheetMessage });
            if (name === 'RNHostView' && !primitive)
              context.report({
                node: specifier,
                message:
                  'Host React Native content inside native Expo UI only in components/ui, because a feature that glues views into a native host sizes them by hand and breaks their layout.',
              });
          }
        if (source === 'react-native') {
          for (const specifier of node.specifiers ?? []) {
            if (
              node.importKind === 'type' ||
              specifier.importKind === 'type' ||
              node.exportKind === 'type' ||
              specifier.exportKind === 'type'
            )
              continue;
            const name = specifier.imported?.name ?? specifier.local?.name;
            if (
              specifier.type !== 'ImportSpecifier' ||
              (controls.has(name) &&
                (!primitive || name === 'Platform' || name === 'Modal'))
            )
              context.report({ node: specifier, message });
          }
          if (node.type === 'ExportAllDeclaration')
            context.report({ node, message });
        }
        if (
          (source === '@expo/ui/swift-ui' ||
            source?.startsWith('@expo/ui/swift-ui/') ||
            source === '@expo/ui/jetpack-compose' ||
            source?.startsWith('@expo/ui/jetpack-compose/')) &&
          !/\.(?:ios|android)\.tsx?$/.test(path)
        )
          context.report({
            node,
            message:
              'Import the universal Expo UI component first; a missing capability belongs in a .ios/.android module, so product views stay platform independent.',
          });
      };
      const sheetHolders = importedFrom(context.sourceCode.ast, (source) =>
        nativeUi.has(source),
      ).namespaces;
      const sheetMember = (node) => {
        if (
          (node.object?.type === 'Identifier' ||
            node.object?.type === 'JSXIdentifier') &&
          sheetHolders.has(node.object.name) &&
          sheetNames.has(node.property?.name)
        )
          context.report({ node, message: sheetMessage });
      };
      return {
        ImportDeclaration: check,
        ExportNamedDeclaration: check,
        ExportAllDeclaration: check,
        MemberExpression: sheetMember,
        JSXMemberExpression: sheetMember,
      };
    },
  },
};
