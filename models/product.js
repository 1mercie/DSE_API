const pool = require('../config/db');

class Product {
    // Create new product
    static async create({ name, description, price, category, quantity, reorder_level = 10, image_url = null }) {
        const [result] = await pool.execute(
            `INSERT INTO products (name, description, price, category, quantity, reorder_level, image_url) 
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [name, description, price, category, quantity, reorder_level, image_url]
        );

        return result.insertId;
    }

    // Find product by ID
    static async findById(id) {
        const [rows] = await pool.execute(
            'SELECT * FROM products WHERE id = ?',
            [id]
        );
        return rows[0];
    }

    // Update product
    static async update(id, updates) {
        const fields = [];
        const values = [];

        const allowedFields = ['name', 'description', 'price', 'category', 'quantity', 'reorder_level', 'image_url'];

        allowedFields.forEach(field => {
            if (updates[field] !== undefined) {
                fields.push(`${field} = ?`);
                values.push(updates[field]);
            }
        });

        if (fields.length === 0) return false;

        values.push(id);

        const [result] = await pool.execute(
            `UPDATE products SET ${fields.join(', ')}, updated_at = NOW() WHERE id = ?`,
            values
        );

        return result.affectedRows > 0;
    }

    // Delete product
    static async delete(id) {
        const [result] = await pool.execute(
            'DELETE FROM products WHERE id = ?',
            [id]
        );
        return result.affectedRows > 0;
    }

    // Search products with filters
    static async search(filters = {}) {
        let query = 'SELECT * FROM products WHERE 1=1';
        const params = [];

        // Apply filters
        if (filters.category) {
            query += ' AND category = ?';
            params.push(filters.category);
        }

        if (filters.minPrice) {
            query += ' AND price >= ?';
            params.push(filters.minPrice);
        }

        if (filters.maxPrice) {
            query += ' AND price <= ?';
            params.push(filters.maxPrice);
        }

        if (filters.inStock === 'true') {
            query += ' AND quantity > 0';
        } else if (filters.inStock === 'false') {
            query += ' AND quantity = 0';
        }

        if (filters.search) {
            query += ' AND (name LIKE ? OR description LIKE ?)';
            const searchTerm = `%${filters.search}%`;
            params.push(searchTerm, searchTerm);
        }

        // Sorting
        const sortField = filters.sort || 'created_at';
        const sortOrder = filters.order && filters.order.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';
        query += ` ORDER BY ${sortField} ${sortOrder}`;

        // Pagination
        const page = parseInt(filters.page) || 1;
        const limit = parseInt(filters.limit) || 20;
        const offset = (page - 1) * limit;

        query += ' LIMIT ? OFFSET ?';
        params.push(limit, offset);

        const [rows] = await pool.execute(query, params);

        // Get total count for pagination
        let countQuery = 'SELECT COUNT(*) as total FROM products WHERE 1=1';
        const countParams = [];

        if (filters.category) {
            countQuery += ' AND category = ?';
            countParams.push(filters.category);
        }

        if (filters.search) {
            countQuery += ' AND (name LIKE ? OR description LIKE ?)';
            const searchTerm = `%${filters.search}%`;
            countParams.push(searchTerm, searchTerm);
        }

        const [countRows] = await pool.execute(countQuery, countParams);

        return {
            products: rows,
            total: countRows[0].total,
            page,
            limit,
            totalPages: Math.ceil(countRows[0].total / limit)
        };
    }

    // Get all categories
    static async getCategories() {
        const [rows] = await pool.execute(
            'SELECT DISTINCT category FROM products ORDER BY category'
        );
        return rows.map(row => row.category);
    }

    // Update stock quantity
    static async updateStock(productId, quantityChange, type = 'adjustment', userId = null) {
        const connection = await pool.getConnection();

        try {
            await connection.beginTransaction();

            // Update product quantity
            const [updateResult] = await connection.execute(
                'UPDATE products SET quantity = quantity + ?, updated_at = NOW() WHERE id = ?',
                [quantityChange, productId]
            );

            if (updateResult.affectedRows === 0) {
                throw new Error('Product not found');
            }

            // Log the inventory change
            await connection.execute(
                `INSERT INTO inventory_log (product_id, quantity_change, change_type, created_by, description) 
                 VALUES (?, ?, ?, ?, ?)`,
                [productId, quantityChange, type, userId, `Stock ${type}: ${quantityChange} units`]
            );

            await connection.commit();

            // Get updated product
            const [rows] = await connection.execute(
                'SELECT * FROM products WHERE id = ?',
                [productId]
            );

            return rows[0];
        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }
    }

    // Get low stock alerts
    static async getLowStock() {
        const [rows] = await pool.execute(
            'SELECT * FROM products WHERE quantity <= reorder_level ORDER BY quantity ASC'
        );
        return rows;
    }
}