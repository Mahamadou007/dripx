import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { Layout } from './layout';
import Home from './pages/Home';
import Shop from './pages/Shop';
import Vendors from './pages/Vendors';
import VendorDashboard from './pages/VendorDashboard';
import Admin from './pages/Admin';
import Orders from './pages/Orders';
import Account from './pages/Account';
import ProtectedRoute from './ProtectedRoute';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Home />} />
        <Route path="/shop" element={<Shop />} />
        <Route path="/recherche" element={<Shop />} />
        <Route path="/search" element={<Shop />} />
        <Route path="/vendors" element={<Vendors />} />
        <Route path="/orders" element={<Orders />} />
        <Route path="/account" element={<Account />} />
        
        {/* Vendor Portal Routes */}
        <Route
          path="/vendor"
          element={
            <ProtectedRoute allowedRoles={['vendor', 'admin']}>
              <VendorDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/vendor/dashboard"
          element={
            <ProtectedRoute allowedRoles={['vendor', 'admin']}>
              <VendorDashboard />
            </ProtectedRoute>
          }
        />

        {/* Admin Portal Route */}
        <Route
          path="/admin"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <Admin />
            </ProtectedRoute>
          }
        />

        {/* Fallback */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}