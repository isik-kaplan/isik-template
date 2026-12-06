// Whatever documents the bake chose; a test of fewer, none or a moved one mocks the file itself.
jest.mock('web/src/legal/documents.json', () => require('web/src/__tests__/support/legalDocuments.json'))
