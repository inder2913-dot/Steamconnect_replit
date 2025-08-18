# SAML Authentication Setup Guide
## Configuring Azure Entra ID (Azure AD) for AugVue Agent Portal

This guide will walk you through setting up SAML Single Sign-On (SSO) authentication for the AugVue Agent Portal using Azure Entra ID.

## Prerequisites

1. **Azure Administrator Access**: You need Global Administrator or Application Administrator rights in your Azure tenant
2. **Agent Portal Deployed**: Your AugVue application should be accessible via a public URL
3. **SSL Certificate**: SAML requires HTTPS endpoints

## Step 1: Create Enterprise Application in Azure

1. **Sign in to Azure Portal**
   - Navigate to [Azure Portal](https://portal.azure.com)
   - Go to **Azure Active Directory** → **Enterprise Applications**

2. **Create New Application**
   - Click **+ New application**
   - Select **Create your own application**
   - Choose **Integrate any other application you don't find in the gallery (Non-gallery)**
   - Name: `AugVue Agent Portal`
   - Click **Create**

## Step 2: Configure Single Sign-On

1. **Set up SAML**
   - In your new application, go to **Single sign-on**
   - Select **SAML**

2. **Basic SAML Configuration**
   ```
   Identifier (Entity ID): https://your-domain.com/saml/metadata
   Reply URL (ACS URL): https://your-domain.com/api/auth/saml/callback
   Sign on URL: https://your-domain.com/login
   Logout URL: https://your-domain.com/logout
   ```

3. **SAML Signing Certificate**
   - Download the **Certificate (Base64)**
   - Note the **Login URL** and **Azure AD Identifier**

## Step 3: Configure User Attributes & Claims

Set up the following claims to be sent to your application:

| Claim Name | Source Attribute |
|------------|------------------|
| `email` | user.mail |
| `name` | user.displayname |
| `id` | user.objectid |
| `role` | user.assignedroles |

## Step 4: Assign Users and Groups

1. **Assign Users**
   - Go to **Users and groups**
   - Click **+ Add user/group**
   - Select users who should have access to the Agent Portal
   - Assign appropriate roles (if using role-based access)

## Step 5: Configure AugVue Application

Add the following environment variables to your Replit Secrets:

```bash
# SAML Configuration
SAML_LOGIN_URL=https://login.microsoftonline.com/YOUR_TENANT_ID/saml2
SAML_ISSUER=https://sts.windows.net/YOUR_TENANT_ID/
SAML_CERT_PATH=/path/to/certificate.pem
SAML_CALLBACK_URL=https://your-replit-app.replit.app/api/auth/saml/callback

# JWT Secret (change this!)
JWT_SECRET=your-super-secret-jwt-key-change-this-in-production
```

## Step 6: Install SAML Dependencies (Already Done)

The following packages are already installed:
- `passport-saml`: SAML authentication strategy
- `jsonwebtoken`: JWT token generation
- `bcryptjs`: Password hashing (for fallback auth)

## Step 7: Test the Integration

1. **Access Login Page**
   - Navigate to `https://your-app.replit.app/login`
   - Click "Sign in with Microsoft"

2. **Verify Authentication Flow**
   - Should redirect to Azure login
   - After successful login, should redirect back to agent portal
   - User information should appear in the header

## Environment Variables Reference

| Variable | Description | Example |
|----------|-------------|---------|
| `SAML_LOGIN_URL` | Azure SAML endpoint | `https://login.microsoftonline.com/tenant-id/saml2` |
| `SAML_ISSUER` | Azure AD issuer URL | `https://sts.windows.net/tenant-id/` |
| `SAML_CERT_PATH` | Path to downloaded certificate | `/tmp/azure-cert.pem` |
| `SAML_CALLBACK_URL` | Your app's callback URL | `https://app.replit.app/api/auth/saml/callback` |
| `JWT_SECRET` | Secret for signing JWT tokens | `your-secret-key` |

## Troubleshooting

### Common Issues

1. **"SAML configuration required" message**
   - Ensure all environment variables are set
   - Check that SAML_LOGIN_URL points to your tenant

2. **Certificate errors**
   - Verify the certificate is in Base64 format
   - Ensure the certificate file is accessible

3. **Redirect loop**
   - Check that Reply URL in Azure matches your callback URL exactly
   - Ensure HTTPS is used for all URLs

4. **User not found after login**
   - Verify user claims are configured correctly
   - Check that email attribute is being sent

### Testing Checklist

- [ ] Azure Enterprise Application created
- [ ] SAML configuration completed
- [ ] Certificate downloaded and configured
- [ ] Environment variables set in Replit
- [ ] Users assigned to application
- [ ] Test login with Microsoft button works
- [ ] User information displays correctly
- [ ] Logout functionality works

## Security Considerations

1. **Certificate Management**
   - Certificates expire - set up renewal reminders
   - Store certificates securely

2. **JWT Security**
   - Use a strong, unique JWT secret
   - Consider shorter token expiration times

3. **User Roles**
   - Implement proper role-based access control
   - Regularly review user assignments

## Next Steps

After successful SAML setup:

1. **Test Multi-Agent Access**: Verify multiple agents can log in simultaneously
2. **Role-Based Features**: Implement different permission levels if needed
3. **Session Management**: Consider implementing session timeout policies
4. **Audit Logging**: Add authentication event logging for security

## Support

For additional help:
- Check Azure AD sign-in logs for authentication errors
- Review browser developer tools for client-side issues
- Examine server logs for SAML processing errors

---

*This guide was created for AugVue Agent Portal - A Hexaware Product*