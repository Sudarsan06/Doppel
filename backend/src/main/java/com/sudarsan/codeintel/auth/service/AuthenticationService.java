
package com.sudarsan.codeintel.auth.service;

import com.sudarsan.codeintel.auth.dto.RegisterRequest;
import com.sudarsan.codeintel.auth.dto.LoginRequest;
import com.sudarsan.codeintel.auth.dto.LoginResponse;

public interface AuthenticationService {

    void register(RegisterRequest request);

    LoginResponse login(LoginRequest request);
}
