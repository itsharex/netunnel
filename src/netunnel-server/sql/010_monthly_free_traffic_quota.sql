UPDATE pricing_rules
SET display_name = '每月免费流量',
    description = '每位用户每个自然月可使用 2GB 流量。',
    billing_mode = 'traffic',
    price_per_gb = 0,
    free_quota_bytes = 2147483648,
    subscription_price = 0,
    included_traffic_bytes = 2147483648,
    subscription_period = 'none',
    traffic_reset_period = 'month',
    is_unlimited = false,
    status = 'active',
    updated_at = NOW()
WHERE name = 'default-traffic';

UPDATE pricing_rules
SET status = 'inactive',
    updated_at = NOW()
WHERE name IN ('monthly-unlimited', 'yearly-unlimited');
