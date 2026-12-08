# NAGATERRA BOOKS — Entity Relationship Diagram

```mermaid
erDiagram
    organizations ||--o{ user_profiles : has
    organizations ||--|| company_settings : configures
    organizations ||--o{ financial_years : defines
    organizations ||--o{ accounts : owns
    organizations ||--o{ parties : manages
    organizations ||--o{ products : catalogs
    organizations ||--o{ warehouses : operates

    roles ||--o{ user_profiles : assigned_to
    financial_years ||--o{ journal_entries : scopes

    accounts ||--o{ accounts : parent_of
    accounts ||--o{ journal_entry_lines : debits_credits
    accounts ||--o| bank_accounts : linked_to

    journal_entries ||--|{ journal_entry_lines : contains
    journal_entries ||--o| journal_entries : reverses

    parties ||--o{ party_addresses : has
    parties ||--o{ sales_orders : places
    parties ||--o{ sales_invoices : billed_to
    parties ||--o{ purchase_orders : supplies
    parties ||--o{ purchase_bills : bills_from
    parties ||--o{ receipts : pays
    parties ||--o{ payments : receives
    parties ||--o{ expenses : vendor_for

    product_categories ||--o{ products : groups
    units ||--o{ products : measures
    tax_rates ||--o{ products : defaults_to

    products ||--o{ stock_movements : tracks
    warehouses ||--o{ stock_movements : holds

    sales_orders ||--o{ sales_invoices : fulfills
    sales_invoices ||--|{ sales_invoice_items : has
    sales_invoices ||--o{ payment_allocations : settled_by
    receipts ||--o{ payment_allocations : allocates

    purchase_orders ||--o{ purchase_bills : billed_by
    purchase_bills ||--|{ purchase_bill_items : has
    purchase_bills ||--o{ payment_allocations : settled_by
    payments ||--o{ payment_allocations : allocates

    import_shipments ||--o{ shipment_costs : incurs
    import_shipments ||--o{ landed_cost_allocations : allocates
    purchase_bills ||--o{ import_shipments : ships_under
    sales_invoices ||--o{ export_shipments : ships_under

    bank_accounts ||--o{ bank_reconciliations : reconciles
    bank_reconciliations ||--|{ bank_statement_lines : imports
    journal_entry_lines ||--o{ bank_statement_lines : matched_with

    organizations ||--o{ documents : stores
    organizations ||--o{ audit_logs : records
```
