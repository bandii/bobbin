# Tasks

## 1. Export endpoint
Story: endpoint
Paths: src/Api/Export/**, test/Api/Export/**

- [ ] 1.1 Add GET /orders/export returning CSV; verify with an API test for two orders
- [x] 1.2 Return 400 for an invalid date range; verify with a test

## 2. Export button
Story: button
Paths: web/src/orders/**
Depends: endpoint
Acceptance: the button downloads the file named orders-<date>.csv

- [ ] 2.1 Add the button to the orders page; verify with a component test
