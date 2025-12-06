const pool = require('../config/db');

class Inventory {
    // Get inventory logs
    static async getLogs(filters = {}) {
        let query = `
            SELECT il.*, p.name as product_name, u.name as user_name
            FROM inventory_log il
            LEFT JOIN products p ON il.product_id = p.id
            LEFT JOIN users u ON il.created_by = u.id
            WHERE 1=1
        `;
        const params = [];

        if (filters.productId) {
            query += ' AND il.product_id = ?';
            params.push(filters.productId);
        }

        if (filters.changeType) {
            query += ' AND il.change_type = ?';
            params.push(filters.changeType);
        }

        if (filters.startDate) {
            query += ' AND il.created_at >= ?';
            params.push(filters.startDate);
        }

        if (filters.endDate) {
            query += ' AND il.created_at <= ?';
            params.push(filters.endDate);
        }

        query += ' ORDER BY il.created_at DESC';

        // Pagination
        const page = parseInt(filters.page) || 1;
        const limit = parseInt(filters.limit) || 50;
        const offset = (page - 1) * limit;

        query += ' LIMIT ? OFFSET ?';
        params.push(limit, offset);

        const [rows] = await pool.execute(query, params);

        // Get total count
        let countQuery = 'SELECT COUNT(*) as total FROM inventory_log WHERE 1=1';
        const countParams = [];

        if (filters.productId) {
            countQuery += ' AND product_id = ?';
            countParams.push(filters.productId);
        }

        const [countRows] = await pool.execute(countQuery, countParams);

        return {
            logs: rows,
            total: countRows[0].total,
            page,
            limit,
            totalPages: Math.ceil(countRows[0].total / limit)
        };
    }

    // Get inventory summary
    static async getSummary() {
        const [rows] = await pool.execute(`
            SELECT 
                p.category,
                COUNT(*) as product_count,
                SUM(p.quantity) as total_quantity,
                SUM(p.quantity * p.price) as total_value,
                SUM(CASE WHEN p.quantity <= p.reorder_level THEN 1 ELSE 0 END) as low_stock_count
            FROM products p
            GROUP BY p.category
            ORDER BY p.category
        `);

        return rows;
    }

    // Get inventory value
    static async getInventoryValue() {
        const [rows] = await pool.execute(`
            SELECT 
                SUM(quantity * price) as total_value,
                SUM(quantity) as total_items,
                COUNT(*) as total_products
            FROM products
        `);

        return rows[0];
    }
}