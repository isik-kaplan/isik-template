// The backend's answer, as the bake's documents would give it; a test of fewer, none or a failed one mocks the API.
jest.mock('@/lib/legalDocuments', () => {
  const actual = jest.requireActual('@/lib/legalDocuments')
  const documents = require('web/src/__tests__/support/legalDocuments.json')
  return { ...actual, useLegalDocuments: () => (actual.legalDocumentsAreOn() ? documents : []) }
})
