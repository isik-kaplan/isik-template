import * as asked from '@/lib/proving'

// What expo-router's `router` does here: spies, so a property reads where a screen sent the person.
export const navigation = {
  push: jest.fn(),
  replace: jest.fn(),
  back: jest.fn(),
  navigate: jest.fn(),
  canGoBack: jest.fn(() => false),
}

// What proving is here: asked for, and never given unless a property says so.
export const proving = {
  asked: jest.spyOn(asked, 'askToProve').mockResolvedValue(false),
  settled: jest.spyOn(asked, 'settleProving').mockImplementation(() => undefined),
}

// What useLocalSearchParams answers: the params a property routes a screen with.
export const routeParams: { current: Record<string, string | undefined> } = { current: {} }

// What useSegments answers: the route a property puts a layout on.
export const routeSegments: { current: string[] } = { current: [] }

// What usePathname answers: where in the app somebody is.
export const routePath: { current: string } = { current: '/home' }

export function forgetNavigation() {
  for (const spy of [...Object.values(navigation), ...Object.values(proving)]) spy.mockClear()
  routeParams.current = {}
  routeSegments.current = []
  routePath.current = '/home'
}
